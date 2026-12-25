const buckets=new Map();
export function enforceRateLimit(req,res,options={}){
 const limit=options.limit??30,windowMs=options.windowMs??60000,forwarded=req.headers?.["x-forwarded-for"];
 const ip=(Array.isArray(forwarded)?forwarded[0]:String(forwarded||"")).split(",")[0].trim()||req.socket?.remoteAddress||"unknown";
 const now=Date.now(),key=ip+":"+(options.scope||"default");let bucket=buckets.get(key);
 if(!bucket||now>=bucket.resetAt)bucket={count:0,resetAt:now+windowMs};bucket.count++;buckets.set(key,bucket);
 res.setHeader("X-RateLimit-Limit",String(limit));res.setHeader("X-RateLimit-Remaining",String(Math.max(0,limit-bucket.count)));
 if(bucket.count>limit){res.setHeader("Retry-After",String(Math.max(1,Math.ceil((bucket.resetAt-now)/1000))));res.setHeader("Cache-Control","no-store");res.status(429).json({ok:false,error:"Too many requests. Please wait before trying again."});return false;}
 if(buckets.size>5000)for(const [k,v] of buckets)if(now>=v.resetAt)buckets.delete(k);return true;
}