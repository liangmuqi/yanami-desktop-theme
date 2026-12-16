function mountCompanion(character,markup,controls){
  character.insertAdjacentHTML('beforeend',markup);
  const balance=character.querySelector('#balance');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const menu=document.createElement('div');
  menu.id='pet-menu';menu.hidden=true;
  menu.setAttribute('role','group');menu.setAttribute('aria-label','与杏菜互动');
  character.after(menu);

  // An anchor in the right gutter survives changes of window height and scale.
  let dock=Number.isFinite(controls.position)?controls.position:1;
  let active=false,motion=false,press=null,suppressClick=false;
  let timer=0,hold=0,lastInput=performance.now();
  const clamp=t=>Math.min(1,Math.max(0,t));
  const span=()=>innerHeight-94-14-parseFloat(character.style.height);
  function place(fraction){
    character.style.top=Math.round(94+clamp(fraction)*span())+'px';
  }
  function save(fraction){
    dock=clamp(fraction);place(dock);controls.save(dock);
  }

  // Switch drawings only at action boundaries. No continuous JS render loop.
  function pose(name){character.dataset.pose=name;}
  const canIdle=()=>active&&motion&&!document.hidden&&!reduced.matches&&menu.hidden&&!press;
  function rest(){
    clearTimeout(timer);pose('rest');
    if(canIdle())
      timer=setTimeout(idle,Math.max(0,32000-(performance.now()-lastInput)));
  }
  function idle(){
    if(!canIdle())return;
    if(performance.now()-lastInput<32000)rest();
    else act('snack');
  }
  function act(action){
    clearTimeout(timer);
    if(action==='snack'){
      pose('bite');
      timer=setTimeout(()=>{
        pose('chew');
        timer=setTimeout(finish,1500);
      },950);
    }else{
      pose(action);timer=setTimeout(finish,action==='wave'?2150:1450);
    }
  }
  function finish(){lastInput=performance.now();rest();}
  function card(open){
    character.setAttribute('aria-expanded',String(open));
    if(open){clearTimeout(timer);pose('quota');}
    else finish();
  }
  function closeMenu(focus=false){
    if(menu.hidden)return;
    menu.hidden=true;
    if(focus)character.focus({preventScroll:true});
    finish();
  }
  function openMenu(){
    clearTimeout(hold);controls.dismiss();clearTimeout(timer);pose('rest');
    const box=character.getBoundingClientRect();
    menu.hidden=false;
    menu.style.width=Math.min(144,box.width)+'px';
    menu.style.left=Math.round(box.left+(box.width-menu.offsetWidth)/2)+'px';
    const h=menu.offsetHeight;
    const top=box.top-h-8>=88?box.top-h-8:box.bottom+h+8<=innerHeight-10?box.bottom+8:box.bottom-h;
    menu.style.top=Math.round(top)+'px';
    menu.firstElementChild.focus({preventScroll:true});
  }
  for(const [name,label] of [['usage','查看额度'],['pat','摸摸头'],['snack','喂零食'],['wave','打招呼'],['reset','回到右下角']]){
    const item=document.createElement('button');
    item.type='button';item.dataset.action=name;item.textContent=label;
    item.onclick=()=>{
      closeMenu(true);
      if(name==='usage')controls.usage();
      else if(name==='reset')save(1);
      else act(name);
    };
    menu.append(item);
  }
  menu.onkeydown=e=>{
    const items=[...menu.children],i=items.indexOf(e.target);
    if(e.key==='Escape')closeMenu(true);
    else if(e.key==='ArrowDown'||e.key==='ArrowUp')
      items[(i+(e.key==='ArrowUp'?-1:1)+items.length)%items.length].focus();
    else return;
    e.stopPropagation();e.preventDefault();
  };
  menu.onfocusout=e=>{if(!menu.contains(e.relatedTarget))closeMenu();};
  character.oncontextmenu=e=>{
    if(!active)return;
    e.preventDefault();e.stopPropagation();
    if(!press?.held)openMenu();
  };
  character.addEventListener('keydown',e=>{
    if(!active)return;
    if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10'))openMenu();
    else if(e.key==='ArrowUp'||e.key==='ArrowDown'){
      controls.dismiss();save(dock+(e.key==='ArrowUp'?-24:24)/span());
    }else return;
    e.preventDefault();e.stopPropagation();
  });

  // Keep the original short click for quota. A long press or drag consumes it.
  character.onpointerdown=e=>{
    if(!active||!e.isPrimary||e.button!==0)return;
    suppressClick=false;
    const box=character.getBoundingClientRect();
    press={id:e.pointerId,x:e.clientX,y:e.clientY,top:box.top};
    character.setPointerCapture(e.pointerId);
    clearTimeout(timer);
    hold=setTimeout(()=>{
      suppressClick=press.held=true;controls.dismiss();
      if(e.clientY-box.top<box.height*.45)act('pat');
      else openMenu();
    },460);
  };
  character.onpointermove=e=>{
    if(e.pointerId!==press?.id||press.held)return;
    const dy=e.clientY-press.y;
    if(!press.moved){
      if(Math.hypot(e.clientX-press.x,dy)<6)return;
      clearTimeout(hold);controls.dismiss();clearTimeout(timer);
      suppressClick=press.moved=true;
      character.dataset.dragging='';pose('rest');
    }
    press.fraction=(press.top+dy-94)/span();
    place(press.fraction);
  };
  function release(e){
    if(e&&e.pointerId!==press?.id)return;
    clearTimeout(hold);
    const p=press;press=null;
    if(!p)return;
    if(character.hasPointerCapture(p.id))character.releasePointerCapture(p.id);
    delete character.dataset.dragging;
    if(p.moved){
      if(e?.type==='pointerup')save(p.fraction);
      else place(dock);
    }
    if((!p.held||character.dataset.pose==='rest')&&character.ariaExpanded!=='true')finish();
  }
  character.onpointerup=character.onpointercancel=character.onlostpointercapture=release;
  character.addEventListener('click',e=>{
    if(suppressClick&&e.detail){e.stopImmediatePropagation();e.preventDefault();}
    suppressClick=false;
  },true);

  function sync(){
    release();closeMenu();
    character.dataset.idle=active&&!document.hidden;
    if(character.ariaExpanded!=='true')finish();
  }
  // No input values or conversation text are read.
  function activity(e){
    lastInput=performance.now();
    if(!menu.hidden&&e.type==='pointerdown'&&!e.composedPath().includes(menu))closeMenu();
    if(['bite','chew','pat','wave'].includes(character.dataset.pose)&&!press)rest();
  }
  const events=['keydown','pointerdown','wheel'];
  for(const type of events)document.addEventListener(type,activity,{capture:true,passive:true});
  document.addEventListener('visibilitychange',sync);
  reduced.addEventListener('change',sync);
  sync();
  return {
    show(visible,enabled){
      if(visible&&!press)place(dock);
      if(!menu.hidden)closeMenu();
      if(active===visible&&motion===enabled)return;
      active=visible;motion=enabled;sync();
    },
    card,
    amount(value){
      balance.textContent=value;
      balance.setAttribute('font-size',value.length>4?'51':'60');
    },
    dispose(){
      active=false;sync();clearTimeout(timer);
      for(const type of events)document.removeEventListener(type,activity,true);
      document.removeEventListener('visibilitychange',sync);
      reduced.removeEventListener('change',sync);
      menu.remove();
    }
  };
}
