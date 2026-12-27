import { lookup as dnsLookup } from "node:dns/promises";
import tls from "node:tls";
import net from "node:net";
const HOSTNAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/i;
export function isPublicIPv4(address) {
  if (net.isIP(address) !== 4) return false;
  const [a,b,c] = address.split(".").map(Number);
  if (a===0||a===10||a===127||a>=224) return false;
  if (a===100&&b>=64&&b<=127) return false;
  if (a===169&&b===254) return false;
  if (a===172&&b>=16&&b<=31) return false;
  if (a===192&&((b===0&&(c===0||c===2))||b===168||(b===88&&c===99)||(b===31&&c===196)||(b===52&&c===193)||(b===175&&c===48))) return false;
  if (a===198&&(b===18||b===19||(b===51&&c===100))) return false;
  if (a===203&&b===0&&c===113) return false;
  return true;
}
function cleanName(name) {
  if(!name||typeof name!=="object") return null;
  const out={}; for(const key of ["CN","O","OU","C","ST","L"]) {
    const v=name[key]; if(typeof v==="string"&&v.length<=200) out[key]=v;
    else if(Array.isArray(v)) out[key]=v.filter(x=>typeof x==="string").slice(0,5);
  }
  return Object.keys(out).length?out:null;
}
export function summarizeTlsCertificate(hostname,cert,connection={},now=Date.now()) {
  const from=Date.parse(cert?.valid_from||""),to=Date.parse(cert?.valid_to||"");
  const hostnameError=tls.checkServerIdentity(hostname,cert||{});
  let validity="unknown"; if(Number.isFinite(from)&&Number.isFinite(to)) validity=now<from?"not_yet_valid":now>to?"expired":"valid";
  const hostnameMatched=!hostnameError,chainTrusted=connection.authorized===true;
  return {
    status:chainTrusted&&hostnameMatched&&validity==="valid"?"trusted":"untrusted",
    hostnameMatched,hostnameError:hostnameError?String(hostnameError.message||"Hostname mismatch").slice(0,240):null,
    chainTrusted,authorizationError:connection.authorizationError?String(connection.authorizationError).slice(0,240):null,
    validity,validFrom:Number.isFinite(from)?new Date(from).toISOString():null,validTo:Number.isFinite(to)?new Date(to).toISOString():null,
    daysUntilExpiry:Number.isFinite(to)?Math.floor((to-now)/86400000):null,
    subject:cleanName(cert?.subject),issuer:cleanName(cert?.issuer),
    subjectAltName:typeof cert?.subjectaltname==="string"?cert.subjectaltname.slice(0,1200):null,
    serialNumber:typeof cert?.serialNumber==="string"?cert.serialNumber.slice(0,160):null,
    fingerprint256:typeof cert?.fingerprint256==="string"?cert.fingerprint256.slice(0,128):null
  };
}
export async function inspectTlsCertificate(domain,options={}) {
  const hostname=String(domain||"").trim().toLowerCase().replace(/\.$/,"");
  if(!HOSTNAME.test(hostname)||net.isIP(hostname)){const e=new Error("Enter a valid public DNS hostname.");e.code="INVALID_HOST";throw e;}
  const resolver=options.resolver||dnsLookup,connect=options.connect||tls.connect;
  const addresses=await resolver(hostname,{family:4,all:true,verbatim:true});
  if(!Array.isArray(addresses)||!addresses.length||addresses.some(x=>!isPublicIPv4(x.address))){const e=new Error("The hostname did not resolve exclusively to public IPv4 addresses. No TLS connection was attempted.");e.code="NON_PUBLIC_ADDRESS";throw e;}
  const address=addresses[0].address,checkedAt=new Date(options.now??Date.now()).toISOString();
  const result=await new Promise((resolve,reject)=>{
    let settled=false,socket;
    const timer=setTimeout(()=>{if(!settled){settled=true;socket?.destroy();const e=new Error("TLS inspection timed out.");e.code="TLS_TIMEOUT";reject(e);}},7000);
    const finish=(fn,value)=>{if(settled)return;settled=true;clearTimeout(timer);fn(value);};
    try {
      socket=connect({host:hostname,port:443,servername:hostname,rejectUnauthorized:false,lookup:(_h,o,cb)=>{
        if(typeof o==="function")return o(null,address,4);
        if(o?.all)return cb(null,[{address,family:4}]);
        return cb(null,address,4);
      }});
      socket.setTimeout?.(6500);
      socket.once("secureConnect",()=>{
        const peer=socket.getPeerCertificate?.();
        if(!peer||!Object.keys(peer).length){const e=new Error("Remote server did not provide a readable TLS certificate.");e.code="NO_CERTIFICATE";socket.destroy();return finish(reject,e);}
        const certificate=summarizeTlsCertificate(hostname,peer,{authorized:socket.authorized,authorizationError:socket.authorizationError},options.now??Date.now());
        const protocol=socket.getProtocol?.()||null,cipher=socket.getCipher?.();
        socket.end();finish(resolve,{certificate,protocol,cipher:cipher?.name||null});
      });
      socket.once("timeout",()=>{const e=new Error("TLS inspection timed out.");e.code="TLS_TIMEOUT";socket.destroy(e);});
      socket.once("error",e=>finish(reject,e));
    } catch(e){finish(reject,e);}
  });
  return {ok:true,domain:hostname,checkedAt,address,tlsAvailable:true,protocol:result.protocol,cipher:result.cipher,certificate:result.certificate,
    note:"Certificate metadata was inspected over a TLS connection pinned to a validated public IPv4 address. Trust, hostname match and validity are reported separately. This is a point-in-time check, not a full vulnerability or compliance audit."};
}