'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(require.resolve('../src/worker.cjs'),'utf8');
const start=source.indexOf('const requestFile='),end=source.indexOf('\nconst binding=',start);
assert(start>0&&end>start);
let calls=0,closes=0,roots=[],windows=[],quietReturns=0;
const writes=[];
const now=Date.now();
let saved={id:'prior'},request={id:'queued-before-start',at:new Date(now-42000).toISOString()},resumed=false;
const ctx={root:'state',process:{pid:7},path:require('node:path'),wake(){},
 resumeUpdatedClient:async()=>resumed,
 inspect:async()=>({roots,windows}),closeClient:async()=>{closes++},activateClient:async()=>{calls++},
 fs:{watch(){},readFileSync:file=>JSON.stringify(file.endsWith('handled.json')?saved:request),
  writeFileSync:(file,data)=>{if(file.endsWith('handled.json')){saved=JSON.parse(data);writes.push(saved);}}}};
vm.createContext(ctx);vm.runInContext(source.slice(start,end),ctx);
function send(id,ms=now){request={id,at:Number.isFinite(ms)?new Date(ms).toISOString():'bad'};return vm.runInContext('requestPending=true;handleLaunchRequest()',ctx);}
// Run the production injection branch with a fake renderer. Only a fresh
// renderer should receive a payload, and only a new process gets a startup ID.
async function attach(context,owner,installed=false){
 const expressions=[];
 const buildPayload=Object.assign(id=>({id}),{assets:{},revision:'fixture'});
 const evaluate=async expression=>{
  if(expression==='window.__yanamiNative?.startSession(null)'){quietReturns++;return;}
  expressions.push(expression);
  if(expressions.length===1)return {ready:true,installed,art:'profile'};
 };
 Object.assign(context,{performance,buildPayload,owner,connections:new Map([['fixture',{evaluate}]])});
 const apply=source.slice(source.indexOf('async function apply('),source.indexOf('async function activateClient('));
 await vm.runInContext(apply+";processSession=sessionFor(owner);apply({id:'fixture'})",context);
 assert.equal(expressions.length,installed?2:3);
 return installed?undefined:expressions[1].id;
}
(async()=>{
 await ctx.handleLaunchRequest();assert.equal(saved.id,'queued-before-start');assert.equal(saved.state,'activated');
 const reboot={...ctx};delete reboot.handleLaunchRequest;vm.createContext(reboot);vm.runInContext(source.slice(start,end),reboot);
 await reboot.handleLaunchRequest();await send('queued-before-start');
 await send('yesterday',now-100000);await send('future',now+5000);await send('malformed',NaN);
 assert.equal(calls,1);assert.equal(writes[0].mode,'cold');
 const owner={pid:5,created:'first',debug:true};
 roots=[owner];windows=[{pid:5,visible:true,foreground:true}];
 assert.equal(await attach(ctx,owner),'native:process:5:first');
 await send('front');assert.equal(writes.at(-1).mode,'foreground');
 await attach(ctx,owner,true);
 for(const prop of [{foreground:false},{minimized:true},{visible:false}]){
  windows=[{pid:5,visible:true,foreground:true,...prop}];
  await send(JSON.stringify(prop));assert.equal(writes.at(-1).mode,'wake');
  await attach(ctx,owner,true);
  assert.equal(await attach(ctx,owner),null);
 }
 assert.equal(closes,0);assert.equal(calls,5);assert.equal(quietReturns,3);
 windows=[{pid:5,visible:true,foreground:true}];await send('again');
 const reconnect={...ctx};vm.createContext(reconnect);vm.runInContext(source.slice(start,end),reconnect);
 assert.equal(await attach(reconnect,owner),null);
 assert.equal(await attach(reconnect,{...owner,created:'second'}),'native:process:5:second');
 roots=[{pid:6,debug:false}];await send('plain');await send('plain');
 assert.equal(writes.at(-1).mode,'relaunch');assert.equal(closes,1);assert.equal(saved.quietSession,undefined);
 const count=calls;
 resumed=true;await send('update-and-click');assert.equal(calls,count);assert.equal(closes,1);resumed=false;
 roots=[{custom:true}];await assert.rejects(send('custom'),/single official/);
 roots=[{},{}];await assert.rejects(send('multiple'),/single official/);
 roots=[{debug:false}];ctx.closeClient=async()=>{throw Error('identity changed')};
 await assert.rejects(send('fail'),/identity changed/);await send('fail');
 assert.equal(calls,count);assert.equal(closes,1);
 console.log('PASS: pre-start click, restart receipt, stale click, combined update, cold, foreground, quiet background/minimized/hidden, worker restart, PID reuse, plain recovery, dedupe and identity guards.');
})().catch(e=>{console.error(e);process.exitCode=1});
