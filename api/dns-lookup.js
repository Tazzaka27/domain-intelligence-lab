import { enforceRateLimit } from "../lib/guard.js";
import { isValidDnsQueryName } from "../lib/dns-name.js";
const TYPES=new Set(["A","AAAA","CNAME","MX","TXT","NS","DS"]);
const HOSTNAME= /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/i;
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
 if(req.method!=="GET"){res.setHeader("Allow","GET");return res.status(405).json({ok:false,error:"Method not allowed"});}
 if(!enforceRateLimit(req,res,{limit:20,scope:"dns-lookup"}))return;
 const domain=typeof req.query.domain==="string"?req.query.domain.trim().toLowerCase().replace(/\.$/,""):"";
 if(!isValidDnsQueryName(domain))return res.status(400).json({ok:false,error:"Enter a valid public DNS name, such as example.com or _dmarc.example.com."});
 const wanted=typeof req.query.types==="string"?req.query.types.split(",").map(x=>x.trim().toUpperCase()).filter(Boolean):[...TYPES],types=[...new Set(wanted)];
 if(!types.length||types.length>TYPES.size||types.some(x=>!TYPES.has(x)))return res.status(400).json({ok:false,error:"Supported record types: A, AAAA, CNAME, MX, TXT, NS, DS."});
 const checkedAt=new Date().toISOString(),controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),7000);
 try{
  const records=await Promise.all(types.map(async type=>{const url=new URL("https://dns.google/resolve");url.searchParams.set("name",domain);url.searchParams.set("type",type);if(type==="DS")url.searchParams.set("do","1");
   const response=await fetch(url,{headers:{Accept:"application/dns-json"},signal:controller.signal});if(!response.ok)throw new Error("resolver");const data=await response.json();
   return {type,status:Number.isInteger(data.Status)?data.Status:null,authenticatedData:data.AD===true,answers:Array.isArray(data.Answer)?data.Answer.map(a=>({name:String(a.name||""),type:a.type,ttl:a.TTL,data:String(a.data||"")})):[]};}));
  return res.status(200).json({ok:true,domain,source:"Google Public DNS-over-HTTPS",checkedAt,records,summary:{recordTypesChecked:records.length,recordTypesWithAnswers:records.filter(x=>x.answers.length).length,answerCount:records.reduce((n,x)=>n+x.answers.length,0)},methodology:"Point-in-time public DNS resolver observations. Empty answers do not prove a domain is broken. DNS data does not establish legal ownership, registration status, or security."});
 }catch(error){return res.status(502).json({ok:false,error:error?.name==="AbortError"?"DNS lookup timed out. Please try again.":"Public DNS lookup is temporarily unavailable."});}finally{clearTimeout(timeout);}
}