import { lookup } from "node:dns/promises";
import https from "node:https";
import net from "node:net";
import { inspectTlsCertificate } from "../lib/tls-inspect.js";
import { enforceRateLimit } from "../lib/guard.js";
function publicIPv4(ip){if(net.isIP(ip)!==4)return false;const [a,b,c]=ip.split(".").map(Number);
 if(a===0||a===10||a===127||a>=224)return false;if(a===100&&b>=64&&b<=127)return false;if(a===169&&b===254)return false;
 if(a===172&&b>=16&&b<=31)return false;if(a===192&&(b===168||(b===0&&(c===0||c===2))||(b===88&&c===99)))return false;
 if(a===198&&(b===18||b===19||(b===51&&c===100)))return false;if(a===203&&b===0&&c===113)return false;return true;}
function pinnedHead(host,address){return new Promise((resolve,reject)=>{const request=https.request({hostname:host,servername:host,family:4,method:"HEAD",path:"/",timeout:7000,headers:{"User-Agent":"DomainScope-HTTPS-Check/1.1"},lookup:(_h,opts,cb)=>{if(typeof opts==="function")return opts(null,address,4);if(opts?.all)return cb(null,[{address,family:4}]);return cb(null,address,4);}},response=>{response.resume();resolve(response.statusCode||0);});request.on("timeout",()=>request.destroy(new Error("timeout")));request.on("error",reject);request.end();});}
export default async function handler(req,res){
 res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
 if(req.method!=="GET"){res.setHeader("Allow","GET");return res.status(405).json({ok:false,error:"Method not allowed"});}
 if(req.query?.mode==="tls"){
  if(!enforceRateLimit(req,res,{limit:6,scope:"tls-inspect"}))return;
  try{const result=await inspectTlsCertificate(typeof req.query.domain==="string"?req.query.domain:"");return res.status(200).json(result);}
  catch(error){
   if(error?.code==="INVALID_HOST")return res.status(400).json({ok:false,error:error.message});
   if(error?.code==="NON_PUBLIC_ADDRESS")return res.status(200).json({ok:true,domain:String(req.query.domain||""),checkedAt:new Date().toISOString(),tlsAvailable:false,errorType:"non_public_or_unresolvable_address",note:error.message});
   return res.status(200).json({ok:true,domain:String(req.query.domain||""),checkedAt:new Date().toISOString(),tlsAvailable:false,errorType:error?.code==="TLS_TIMEOUT"?"timeout":"tls_connection_error",note:"A TLS certificate could not be retrieved. The exact cause is not confirmed by this check."});
  }
 }
 if(!enforceRateLimit(req,res,{limit:10,scope:"https-check"}))return;
 const domain=typeof req.query.domain==="string"?req.query.domain.trim().toLowerCase().replace(/\.$/,""):"";
 const valid=domain.length<=253&&domain.includes(".")&&domain.split(".").every(x=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x));
 if(!valid||net.isIP(domain))return res.status(400).json({ok:false,error:"Enter a valid public DNS hostname."});
 const checkedAt=new Date().toISOString();
 try{const addresses=await lookup(domain,{family:4,all:true,verbatim:true});
  if(!addresses.length||addresses.some(x=>!publicIPv4(x.address)))return res.status(200).json({ok:true,domain,checkedAt,httpsReachable:false,errorType:"non_public_or_unresolvable_address",note:"The hostname did not resolve exclusively to public IPv4 addresses. No connection was attempted."});
  const status=await pinnedHead(domain,addresses[0].address);return res.status(200).json({ok:true,domain,checkedAt,httpsReachable:true,httpStatus:status,note:"The public HTTPS endpoint responded and its TLS certificate was accepted. The resolved IPv4 address was pinned and redirects are not followed. This is not a full TLS audit."});
 }catch(error){return res.status(200).json({ok:true,domain,checkedAt,httpsReachable:false,errorType:error?.message==="timeout"?"timeout":"connection_or_tls_error",note:"HTTPS could not be confirmed from this check. The result does not identify the exact cause."});}
}