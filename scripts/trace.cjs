'use strict';
// Offline only: measure colour/alpha edges in the supplied artwork, then walk
// connected ridges to produce ordered pen strokes. Never write source images.
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const root=path.resolve(__dirname,'../assets');
const {assets}=require('../assets/manifest.json');
const regions=require('./ink-regions.json');
const dir=path.join(root,'strokes');
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
function simplify(points){
  const keep=new Set([0,points.length-1]),ranges=[[0,points.length-1]];
  while(ranges.length){
    const [a,b]=ranges.pop(),[x,y]=points[a],dx=points[b][0]-x,dy=points[b][1]-y;
    let best=.84,split=0;
    for(let i=a+1;i<b;i++){
      const u=points[i][0]-x,v=points[i][1]-y;
      const t=clamp((u*dx+v*dy)/(dx*dx+dy*dy||1),0,1);
      const d=(u-dx*t)**2+(v-dy*t)**2;
      if(d>best){best=d;split=i;}
    }
    if(split){keep.add(split);ranges.push([a,split],[split,b]);}
  }
  return points.filter((_,i)=>keep.has(i));
}
function strokes(data,w,h,profile){
  const n=w*h,mag=new Float32Array(n),axis=new Int32Array(n),ridge=new Uint8Array(n);
  const lum=new Float32Array(n);
  for(let i=0;i<n;i++){
    const j=i*4,l=data[j]*.28+data[j+1]*.56+data[j+2]*.16;
    lum[i]=(282-l)*data[j+3]/255;
  }
  for(let i=w+1;i<n-w-1;i++){
    const dx=lum[i+1]-lum[i-1],dy=lum[i+w]-lum[i-w];
    mag[i]=Math.hypot(dx,dy);
    axis[i]=Math.abs(dx)>2.414*Math.abs(dy)?1:Math.abs(dy)>2.414*Math.abs(dx)?w:dx*dy>=0?w+1:w-1;
  }
  const seeds=[];
  for(let i=2*w;i<n-2*w;i++){
    if(i%w<2||i%w>w-3)continue;
    const m=mag[i],a=axis[i];
    if(m<14||m<mag[i-a]||m<=mag[i+a])continue;
    ridge[i]=1;
    if(m>30)seeds.push(i);
  }
  seeds.sort((a,b)=>mag[b]-mag[a]);
  const dirs=[1,-1,w,-w,w+1,w-1,-w+1,-w-1];
  function walk(i){
    const ids=[];
    let last=0;
    for(;;){
      let step=0,best=-Infinity;
      for(const offset of dirs){
        if(!ridge[i+offset])continue;
        const score=mag[i+offset]*.16+(last===offset?20:0)+(axis[i]===axis[i+offset]?10:0);
        if(score>best){best=score;step=offset;}
      }
      if(!step)return ids;
      i+=step;ridge[i]=0;ids.push(i);last=step;
    }
  }
  const result=[],[fx,fy]=profile.face,r=profile.radius;
  for(const i of seeds){
    if(!ridge[i])continue;
    ridge[i]=0;
    const ids=[...walk(i).reverse(),i,...walk(i)];
    const size=ids.length,alpha=mag[i];
    const x=i%w/w*345,y=Math.floor(i/w)/w*345;
    const eye=Math.hypot(fx-x,fy-y)<r*.65;
    if(size<(eye?5:alpha>75?8:15))continue;
    const pts=simplify(ids.map(p=>[p%w,Math.floor(p/w)]));
    if(pts[0][1]>pts.at(-1)[1])pts.reverse();
    const contour=size>w*.10;
    const order=clamp((y-(fy-r))/(r*2.6),0,1);
    const layer=eye?1:Math.abs(x-fx)<r*1.95&&y<fy+r*.8?0:2;
    const delay=layer===0?order*330:layer===1?350+order*135:496+order*147;
    const start=Math.round(delay+(contour?0:130));
    const duration=clamp(Math.round(500*size/w),100,383);
    const line=alpha>85?2:alpha>40?1:0;
    result.push({size,start,duration,line,d:'M'+pts.map(p=>p.join(' ')).join('L')});
  }
  // Only the leading strokes need individual dash animations. Group fine
  // details by value and timing to keep the DOM small even for hatching.
  result.sort((a,b)=>b.size-a.size);
  const paths=[],fine=new Map();
  for(const p of result){
    if(paths.length<55&&p.size>55){paths.push([p.line,p.start,p.duration,p.d]);continue;}
    const start=Math.round((p.start+95)/90)*90,key=start+'-'+p.line;
    if(!fine.has(key))fine.set(key,[p.line,start,0,'']);
    fine.get(key)[3]+=p.d;
  }
  return [...paths,...fine.values()];
}
async function trace(id){
  const spec=assets[id],profile=regions[id],filename=path.join(root,spec.file);
  const source=sharp(filename),{width,height}=await source.metadata();
  const {data,info}=await source.resize(880).ensureAlpha().blur(.85).raw().toBuffer({resolveWithObject:true});
  const paths=strokes(data,info.width,info.height,profile);
  const result={width,height,w:info.width,h:info.height,paths,hair:profile.hair,eyes:profile.eyes};
  fs.writeFileSync(path.join(dir,id+'.json'),JSON.stringify(result)+'\n');
  console.log(id,paths.length+' groups',Math.round(JSON.stringify(result).length/1024)+' KiB');
}
(async()=>{
  fs.mkdirSync(dir,{recursive:true});
  const ids=process.argv.slice(2);
  for(const id of ids.length?ids:Object.keys(assets))await trace(id);
})().catch(e=>{console.error(e);process.exitCode=1;});
