'use strict';
const {spawn}=require('node:child_process'),{createInterface}=require('node:readline');
const path=require('node:path');
// Resolve the CLI from the worker’s verified Store package. No shell, model turn or socket.
function readQuota(executable,launch=spawn){
 return new Promise((resolve,reject)=>{
  const cli=path.join(path.dirname(executable),'resources','codex.exe');
  const child=launch(cli,['app-server','--listen','stdio://'],{windowsHide:true,stdio:['pipe','pipe','ignore']});
  const lines=createInterface({input:child.stdout});
  const timer=setTimeout(()=>finish(Error('timeout')),12000);
  let finished=false;
  function finish(error,result){
   if(finished)return;
   finished=true;clearTimeout(timer);lines.close();child.stdin.end();
   if(child.exitCode==null)setTimeout(()=>{if(child.exitCode==null)child.kill()},1500).unref();
   if(error)reject(error);else resolve(result);
  }
  child.once('error',finish);child.stdin.once('error',finish);
  child.once('close',()=>finish(Error('closed')));
  const send=msg=>child.stdin.write(JSON.stringify(msg)+'\n');
  lines.on('line',line=>{
   let reply;try{reply=JSON.parse(line)}catch{return}
   if(reply.id!==1&&reply.id!==2)return;
   if(reply.error)return finish(Error('rpc '+reply.error.code));
   if(reply.id===1){
    send({method:'initialized'});
    send({id:2,method:'account/rateLimits/read'});
   }else finish(null,reply.result);
  });
  send({id:1,method:'initialize',params:{clientInfo:{name:'yanami_desktop_theme',title:'Yanami Desktop Theme',version:'0.2.0'}}});
 });
}

function normalizeQuota(result){
 const groups=Object.values(result.rateLimitsByLimitId||{});
 if(!groups.length&&result.rateLimits)groups.push(result.rateLimits);
 return {updatedAt:Date.now(),groups:groups.map(g=>({
  name:g.limitName||g.limitId||'Codex',
  windows:['primary','secondary'].filter(id=>g[id]).map(id=>{
   const w=g[id];
   return {id,remaining:Number.isFinite(w.usedPercent)?Math.max(0,Math.min(100,100-w.usedPercent)):null,
    minutes:Number.isFinite(w.windowDurationMins)?w.windowDurationMins:null,
    resetsAt:Number.isFinite(w.resetsAt)?w.resetsAt:null};
  })
 })).filter(g=>g.windows.length)};
}
function createUsageReader(read=readQuota){
 let cache,flight;
 return async function usage(executable,payload){
  let request;
  try{request=JSON.parse(payload)}catch{return}
  if(typeof request?.id!=='string'||!/^[a-z0-9]+-\d{1,10}$/.test(request.id)||request.id.length>50)return;
  const fresh=cache&&Date.now()-cache.updatedAt<(request.force===true?3000:30000);
  if(!fresh&&!flight){
   flight=read(executable).then(normalizeQuota).then(value=>cache=value).finally(()=>{flight=null});
  }
  try{return {id:request.id,data:fresh?cache:await flight}}
  catch{return {id:request.id,data:{error:'暂时无法读取本机 Codex 额度，请稍后再试。'}}}
 };
}
module.exports={createUsageReader,readQuota,normalizeQuota};
