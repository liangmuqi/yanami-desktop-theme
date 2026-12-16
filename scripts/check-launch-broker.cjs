'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(require.resolve('../src/worker.cjs'),'utf8');
const start=source.indexOf('async function handleLaunchRequest(){'),end=source.indexOf('\nconst binding=',start);
assert(start>0&&end>start);
let calls=0,closes=0,roots=[],windows=[];
const writes=[];
const ctx={lastLaunchId:null,requestFile:'request',root:'state',process:{pid:7},path:require('node:path'),pendingWake:null,
 inspect:async()=>({roots,windows}),closeClient:async()=>{closes++},activateClient:async()=>{calls++},
 fs:{readFileSync:()=>JSON.stringify(ctx.request),writeFileSync:(_,data)=>writes.push(JSON.parse(data))}};
vm.createContext(ctx);vm.runInContext(source.slice(start,end),ctx);
function request(id){ctx.request={id};ctx.requestPending=true;return ctx.handleLaunchRequest();}
(async()=>{
 await request('cold');await request('cold');await ctx.handleLaunchRequest();
 assert.equal(calls,1);assert.equal(writes[0].mode,'cold');
 roots=[{pid:5,debug:true}];windows=[{pid:5,visible:true,foreground:true}];
 await request('front');assert.equal(writes.at(-1).mode,'foreground');assert.equal(ctx.pendingWake,null);
 for(const prop of [{foreground:false},{minimized:true},{visible:false}]){
  windows=[{pid:5,visible:true,foreground:true,...prop}];
  await request(JSON.stringify(prop));assert.equal(ctx.pendingWake.pid,5);assert.equal(writes.at(-1).mode,'wake');
 }
 assert.equal(closes,0);
 roots=[{pid:6,debug:false}];await request('plain');await request('plain');
 assert.equal(writes.at(-1).mode,'relaunch');assert.equal(closes,1);assert.equal(ctx.pendingWake,null);
 const count=calls;
 roots=[{custom:true}];await assert.rejects(request('custom'),/single official/);
 roots=[{},{}];await assert.rejects(request('multiple'),/single official/);
 roots=[{debug:false}];ctx.closeClient=async()=>{throw Error('identity changed')};
 await assert.rejects(request('fail'),/identity changed/);await request('fail');
 assert.equal(calls,count);assert.equal(closes,1);
 console.log('PASS: cold, foreground, background, minimized, hidden, plain recovery, dedupe and identity guards.');
})().catch(e=>{console.error(e);process.exitCode=1});
