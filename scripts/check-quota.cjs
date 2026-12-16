'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {EventEmitter}=require('node:events'),{PassThrough,Writable}=require('node:stream');
const {createUsageReader,readQuota,normalizeQuota}=require('../src/quota-bridge.js');
const native={rateLimits:{limitId:'codex',primary:{usedPercent:24.5,windowDurationMins:300,resetsAt:1800000000},secondary:{usedPercent:100}}};
(async()=>{
 const sent=[];
 const result=await readQuota(path.resolve('app','ChatGPT.exe'),(file,args,options)=>{
  assert.equal(file,path.resolve('app','resources','codex.exe'));
  assert.deepEqual(args,['app-server','--listen','stdio://']);
  assert(options.windowsHide);
  const child=new EventEmitter();child.exitCode=0;
  child.stdout=new PassThrough();
  child.stdin=new Writable({write(chunk,encoding,cb){
   const msg=JSON.parse(String(chunk));sent.push(msg.method);
   if(msg.id)queueMicrotask(()=>child.stdout.write(JSON.stringify({id:msg.id,result:msg.id===1?{}:native})+'\n'));
   cb();
  }});
  return child;
 });
 assert.deepEqual(sent,['initialize','initialized','account/rateLimits/read']);
 const [short,long]=normalizeQuota(result).groups[0].windows;
 assert.equal(short.remaining,75.5);assert.equal(short.resetsAt,1800000000);assert.equal(long.remaining,0);
 assert.equal(normalizeQuota({rateLimitsByLimitId:{codex:{primary:{}}}}).groups[0].windows[0].remaining,null);
 let calls=0;
 const usage=createUsageReader(async()=>{calls++;return native});
 assert.equal(await usage('app','{}'),undefined);assert.equal(calls,0);
 const request=i=>usage('app',JSON.stringify({id:'demo-'+i,method:'ignored',force:true}));
 const [a,b]=await Promise.all([request(1),request(2)]);
 assert.equal(a.id,'demo-1');assert.equal(b.id,'demo-2');assert.deepEqual(a.data,b.data);
 await request(3);assert.equal(calls,1);
 const failed=await createUsageReader(async()=>{throw Error('unavailable')})('app','{"id":"error-1"}');
 assert(failed.data.error);assert(!failed.data.groups);
 console.log('PASS: read-only stdio, normalized quota, coalescing, refresh, no invented data on failure.');
})().catch(e=>{console.error(e);process.exitCode=1});
