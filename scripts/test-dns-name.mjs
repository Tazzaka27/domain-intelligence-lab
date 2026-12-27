import assert from "node:assert/strict";
import { isValidDnsQueryName } from "../lib/dns-name.js";
for (const value of ["example.com","www.example.com","example.xn--fiqs8s","xn--bcher-kva.de","_dmarc.example.com","_domainkey.example.com","_acme-challenge.example.com","_sip._tcp.example.com","_udp._dns-sd._udp.example.co.uk"]) assert.equal(isValidDnsQueryName(value),true,value);
for (const value of ["localhost","example","127.0.0.1","-bad.example.com","bad-.example.com","foo_bar.example.com","bad..example.com","_dmarc","_bad-.example.com","a".repeat(64)+".com","example.com/evil","example.xn--","example.xn--a"]) assert.equal(isValidDnsQueryName(value),false,value);
console.log("DNS service-label validation tests passed.");
