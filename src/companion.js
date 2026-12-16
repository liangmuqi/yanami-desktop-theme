function mountCompanion(character,markup){
  character.insertAdjacentHTML('beforeend',markup);
  const balance=character.querySelector('#balance');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const pauseMs=32000;
  let onStage=false,enabled=false,timer=0,lastInput=performance.now();
  function stop(){
    clearTimeout(timer);timer=0;
    character.dataset.pose='rest';
  }
  function planSnack(){
    timer=0;
    if(!onStage||document.hidden||!enabled||reduced.matches||character.ariaExpanded==='true')return;
    const wait=pauseMs-(performance.now()-lastInput);
    if(wait>0){timer=setTimeout(planSnack,wait+1);return;}
    character.dataset.pose='snack';
    timer=setTimeout(()=>{stop();lastInput=performance.now();planSnack();},3000);
  }
  function sync(){
    stop();
    character.dataset.idle=onStage&&!document.hidden;
    planSnack();
  }
  // No input values or conversation text are read.
  function activity(){
    lastInput=performance.now();
    if(character.dataset.pose==='snack')sync();
  }
  const events=['keydown','pointerdown','wheel'];
  for(const type of events)document.addEventListener(type,activity,{capture:true,passive:true});
  document.addEventListener('visibilitychange',sync);
  reduced.addEventListener('change',sync);
  sync();
  return {
    show(active,motion){
      if(onStage===active&&enabled===motion)return;
      onStage=active;enabled=motion;sync();
    },
    card(open){
      character.setAttribute('aria-expanded',String(open));
      lastInput=performance.now();sync();
    },
    amount(value){balance.textContent=value;},
    dispose(){
      stop();
      for(const type of events)document.removeEventListener(type,activity,true);
      document.removeEventListener('visibilitychange',sync);
      reduced.removeEventListener('change',sync);
    }
  };
}
