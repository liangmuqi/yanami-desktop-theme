// Animate measured strokes and a few art-directed mattes. The real image stays
// in its original layer so it can always complete the handoff to the chat.
function drawOpening(img,metric,theme,animate){
  if(!metric||metric.width!==img.naturalWidth||metric.height!==img.naturalHeight||
     !metric.paths?.length||(theme==='ink'&&(!metric.hair||!metric.eyes)))return false;
  const {w,h}=metric,ink=theme==='ink';
  const element=(parent,tag,attrs)=>{
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [name,value] of Object.entries(attrs))el.setAttribute(name,value);
    parent?.append(el);return el;
  };
  const svg=element(null,'svg',{viewBox:'0 0 '+w+' '+h,'aria-hidden':'true',class:'ink-drawing'});
  const defs=element(svg,'defs',{});
  element(defs,'image',{id:'pen-source',width:w,height:h,href:img.src});
  if(ink)for(const key of ['hair','eyes']){
    const clip=element(defs,'clipPath',{id:'pen-'+key});
    element(clip,'path',{d:metric[key],transform:'scale('+w/345+')','clip-rule':'evenodd'});
  }
  const fill=(key,filter)=>{
    const node=element(svg,'use',{href:'#pen-source',...(key?{'clip-path':'url(#pen-'+key+')'}:{})});
    if(filter)node.style.filter=filter;
    return node;
  };
  // Colour families follow the contours in the source, including hair strands
  // and ribbons. There are no rectangular wipes or hard blocks over skin.
  function pigment(id,alpha){
    const filter=element(defs,'filter',{id,'color-interpolation-filters':'sRGB',x:0,y:0,width:'100%',height:'100%'});
    element(filter,'feColorMatrix',{type:'matrix',values:'1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  '+alpha});
    element(filter,'feComposite',{in2:'SourceGraphic',operator:'in'});
    return fill(null,'url(#'+id+')');
  }
  const grey=fill(null,'grayscale(1)');
  const blacks=pigment('pen-key','-1.8 -3.1 -1.1 0 1.72');
  blacks.style.filter+=' grayscale(1)';
  const drawing=element(svg,'g',{'stroke-linecap':'round','stroke-linejoin':'round',fill:'none',stroke:ink?'#211f25':'#1d2535'});
  for(const [weight,start,duration,d] of metric.paths){
    const line=element(drawing,'path',{d,'stroke-width':[.96,1.38,2.08][weight],opacity:[.55,.81,1][weight]});
    if(duration){
      line.setAttribute('pathLength','1');
      line.style.strokeDasharray='1 1';
      animate(line,[{strokeDashoffset:'1',opacity:0},{opacity:1,offset:.05},{strokeDashoffset:'0',opacity:1}],{delay:start,duration,easing:'ease-out'});
    }else{
      animate(line,[{opacity:0},{opacity:[.55,.81,1][weight]}],{delay:start,duration:147});
    }
  }
  // A brief indigo wash on the hair and iris preserves the original luminance.
  if(ink){
    const filter=element(defs,'filter',{id:'pen-blue','color-interpolation-filters':'sRGB',x:0,y:0,width:'100%',height:'100%'});
    const table=element(filter,'feComponentTransfer',{});
    for(const [channel,values] of [['R','.025 .07 .13 .39 .79 1'],['G','.06 .16 .30 .54 .8 1'],['B','.14 .35 .61 .84 .815 1']]){
      element(table,'feFunc'+channel,{type:'table',tableValues:values});
    }
    for(const key of ['hair','eyes']){
      const wash=fill(key,'url(#pen-blue)');
      animate(wash,[{opacity:0},{opacity:key==='hair'?.82:1,offset:.38},{opacity:1,offset:.62},{opacity:0}],
        {delay:key==='hair'?1210:1270,duration:900,easing:'ease-in-out'});
    }
  }
  const fade=(el,from,to,delay,duration)=>animate(el,[{opacity:from},{opacity:to}],{delay,duration,easing:'ease-in-out'});
  fade(blacks,0,.95,648,387);
  fade(grey,0,ink?1:.94,975,ink?460:565);
  if(!ink){
    fade(pigment('pen-azure','-8 0 8 0 -.4'),0,1,1070,390);
    fade(pigment('pen-honey','6 0 -6 0 -1.9'),0,1,1240,300);
    fade(pigment('pen-peach','8 0 -8 0 -.42'),0,1,1400,310);
  }
  fade(drawing,1,0,1110,650);
  fade(svg,1,0,ink?1910:1690,ink?295:240);
  fade(img,0,1,1490,380);
  // For white portraits, include the curl that the old pan cropped away.
  if(!ink)Object.assign(img.style,{width:'433px',left:'-1px',top:'-1px'});
  Object.assign(svg.style,{position:'absolute',pointerEvents:'none',left:img.offsetLeft+'px',top:img.offsetTop+'px',
    width:img.offsetWidth+'px',height:img.offsetHeight+'px',overflow:'hidden'});
  img.after(svg);
  return true;
}
