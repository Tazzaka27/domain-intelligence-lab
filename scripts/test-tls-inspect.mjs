import assert from "node:assert/strict";
import {EventEmitter} from "node:events";
import {inspectTlsCertificate,isPublicIPv4,summarizeTlsCertificate} from "../lib/tls-inspect.js";
assert.equal(isPublicIPv4("8.8.8.8"),true);assert.equal(isPublicIPv4("1.1.1.1"),true);
for(const ip of ["0.0.0.0","10.0.0.1","100.64.0.1","127.0.0.1","169.254.1.1","172.16.0.1","192.0.0.1","192.0.2.1","192.168.1.1","198.18.0.1","198.51.100.1","203.0.113.1","224.0.0.1","255.255.255.255","::1"])assert.equal(isPublicIPv4(ip),false,ip);
const now=Date.parse("2026-12-26T00:00:00.000Z"),cert={subject:{CN:"example.com",O:"Example Org"},issuer:{CN:"Example Test CA"},subjectaltname:"DNS:example.com, DNS:www.example.com",valid_from:"Dec 25 00:00:00 2026 GMT",valid_to:"Dec 25 00:00:00 2027 GMT",serialNumber:"01AB",fingerprint256:"AA:BB:CC"};
const good=summarizeTlsCertificate("example.com",cert,{authorized:true},now);assert.equal(good.status,"trusted");assert.equal(good.hostnameMatched,true);assert.equal(good.validity,"valid");assert.equal(good.daysUntilExpiry,364);
const mismatch=summarizeTlsCertificate("wrong.example",cert,{authorized:true},now);assert.equal(mismatch.hostnameMatched,false);assert.equal(mismatch.status,"untrusted");
const expired=summarizeTlsCertificate("example.com",{...cert,valid_to:"Dec 25 00:00:00 2025 GMT"},{authorized:true},now);assert.equal(expired.validity,"expired");assert.equal(expired.status,"untrusted");
const untrusted=summarizeTlsCertificate("example.com",cert,{authorized:false,authorizationError:"SELF_SIGNED_CERT_IN_CHAIN"},now);assert.equal(untrusted.chainTrusted,false);assert.equal(untrusted.status,"untrusted");

let connectOptions=null;
const fakeSocket=new EventEmitter();
fakeSocket.setTimeout=()=>{};
fakeSocket.getPeerCertificate=()=>cert;
fakeSocket.authorized=true;
fakeSocket.authorizationError=null;
fakeSocket.getProtocol=()=>"TLSv1.3";
fakeSocket.getCipher=()=>({name:"TLS_AES_256_GCM_SHA384"});
fakeSocket.end=()=>{};
fakeSocket.destroy=()=>{};
const inspected=await inspectTlsCertificate("example.com",{
  now,
  resolver:async()=>[{address:"93.184.216.34",family:4}],
  connect:options=>{connectOptions=options;queueMicrotask(()=>fakeSocket.emit("secureConnect"));return fakeSocket;}
});
assert.equal(inspected.tlsAvailable,true);
assert.equal(inspected.address,"93.184.216.34");
assert.equal(inspected.certificate.status,"trusted");
assert.equal(connectOptions.servername,"example.com");
assert.equal(connectOptions.rejectUnauthorized,false);
await new Promise((resolve,reject)=>connectOptions.lookup("example.com",{},(error,address,family)=>{if(error)return reject(error);assert.equal(address,"93.184.216.34");assert.equal(family,4);resolve();}));
let connectAttempted=false;
await assert.rejects(()=>inspectTlsCertificate("example.com",{
  resolver:async()=>[{address:"93.184.216.34",family:4},{address:"127.0.0.1",family:4}],
  connect:()=>{connectAttempted=true;throw new Error("must not connect");}
}),error=>error.code==="NON_PUBLIC_ADDRESS");
assert.equal(connectAttempted,false,"Mixed public/private DNS answers must be rejected before connecting");
await assert.rejects(()=>inspectTlsCertificate("localhost"),error=>error.code==="INVALID_HOST");
console.log("TLS inspection helper tests passed.");