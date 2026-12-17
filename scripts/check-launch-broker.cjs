'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(require.resolve('../src/worker.cjs'),'utf8');
const start=source.indexOf('const requestFile='),end=source.indexOf('\nconst binding=',start);
assert(start>0&&end>start);
let calls=0,closes=0,roots=[],windows=[];
const writes=[];
const now=Date.now();
let saved={id:'prior'},request={id:'queued-before-start',at:new Date(now-42000).toISOString()},resumed=false;
const ctx={root:'state',process:{pid:7},path:require('node:path'),wake(){},
 resumeUpdatedClient:async()=>resumed,
 inspect:async()=>({roots,windows}),closeClient:async()=>{closes++},activateClient:async()=>{calls++},
 fs:{watch(){},readFileSync:file=>JSON.stringify(file.endsWith('handled.json')?saved:request),
  writeFileSync:(_,data)=>{saved=JSON.parse(data);writes.push(saved);}}};
vm.createContext(ctx);vm.runInContext(source.slice(start,end),ctx);
function send(id,ms=now){request={id,at:Number.isFinite(ms)?new Date(ms).toISOString():'bad'};return vm.runInContext('requestPending=true;handleLaunchRequest()',ctx);}
(async()=>{
 await ctx.handleLaunchRequest();assert.equal(saved.id,'queued-before-start');assert.equal(saved.state,'activated');
 const reboot={...ctx};delete reboot.handleLaunchRequest;vm.createContext(reboot);vm.runInContext(source.slice(start,end),reboot);
 await reboot.handleLaunchRequest();await send('queued-before-start');
 await send('yesterday',now-100000);await send('future',now+5000);await send('malformed',NaN);
 assert.equal(calls,1);assert.equal(writes[0].mode,'cold');
 roots=[{pid:5,debug:true}];windows=[{pid:5,visible:true,foreground:true}];
 await send('front');assert.equal(writes.at(-1).mode,'foreground');assert.equal(vm.runInContext('pendingWake',ctx),null);
 for(const prop of [{foreground:false},{minimized:true},{visible:false}]){
  windows=[{pid:5,visible:true,foreground:true,...prop}];
  await send(JSON.stringify(prop));assert.equal(vm.runInContext('pendingWake',ctx).pid,5);assert.equal(writes.at(-1).mode,'wake');
 }
 assert.equal(closes,0);
 roots=[{pid:6,debug:false}];await send('plain');await send('plain');
 assert.equal(writes.at(-1).mode,'relaunch');assert.equal(closes,1);assert.equal(vm.runInContext('pendingWake',ctx),null);
 const count=calls;
 resumed=true;await send('update-and-click');assert.equal(calls,count);assert.equal(closes,1);resumed=false;
 roots=[{custom:true}];await assert.rejects(send('custom'),/single official/);
 roots=[{},{}];await assert.rejects(send('multiple'),/single official/);
 roots=[{debug:false}];ctx.closeClient=async()=>{throw Error('identity changed')};
 await assert.rejects(send('fail'),/identity changed/);await send('fail');
 assert.equal(calls,count);assert.equal(closes,1);
 console.log('PASS: pre-start click, restart receipt, stale click, combined update, cold, foreground, background, minimized, hidden, plain recovery, dedupe and identity guards.');
})().catch(e=>{console.error(e);process.exitCode=1});
