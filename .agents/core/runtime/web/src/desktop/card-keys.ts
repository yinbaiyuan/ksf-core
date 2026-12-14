import {integrate,spring} from '../../../../applications/sdk/src/primitives/contact';

const keys='.desktop-card-frame .tm-card-tool, .desktop-card-frame .work-stats-actions>button';
const properties=['load','rise','bias','tilt-x','tilt-y','roll','shine','light-x','spot-y'] as const;

// Apply the SDK key springs to native app buttons. No pointer capture and no
// synthetic click: the application retains its events and command lifecycle.
function follow(button:HTMLButtonElement) {
  const x=spring(0),y=spring(0),hover=spring(0),load=spring(0);
  let px=0,py=0,over=false,down=false,until=0,frame=0,last=0;
  let box=button.getBoundingClientRect();
  const set=(prop:typeof properties[number],value:number,unit='')=>
    button.style.setProperty('--ksf-'+prop,value.toFixed(3)+unit);
  function reset(){
    cancelAnimationFrame(frame);
    frame=until=0;
    over=down=false;
    button.removeAttribute('data-pressing');
    button.removeAttribute('data-card-load');
    for(const prop of properties)button.style.removeProperty('--ksf-'+prop);
    for(const s of [x,y,hover,load])s.x=s.v=0;
  }
  function paint(time:number) {
    frame=0;
    if(!button.isConnected||document.hidden)return reset();
    // Input can arrive after the current frame's timestamp. Always advance
    // at least one substep, even when the pointer then stays perfectly still.
    let dt=Math.max(.001, Math.min(.05,(time-last)/1000)),moving=false;
    last=time;
    const pressed=down||time<until;
    while(dt>0){
      const h=Math.min(dt,1/160);
      const a=integrate(x,px,28,.82,h), b=integrate(y,py,28,.82,h);
      const c=integrate(hover,+over,23,.77,h);
      const d=integrate(load,+pressed,pressed?45:32,pressed ? .85 : .62,h);
      moving=a||b||c||d;
      dt-=h;
    }
    if(!moving&&!over&&!pressed)return reset();
    const pressure=load.x, gloss=hover.x, bias=pressure*x.x, wide=box.width>64;
    if(!button.hasAttribute('data-pressing'))button.dataset.pressing='';
    // Keep type sharp under a stationary pointer. Only pressure tilts the face.
    button.toggleAttribute('data-card-load',Math.abs(pressure)>.003);
    set('load',pressure);
    set('rise',1.55*pressure,'px');
    set('bias',-.3*bias,'px');
    set('tilt-x',-y.x*2.9*pressure,'deg');
    set('tilt-y',x.x*(wide?1.8:2.65)*pressure,'deg');
    set('roll',bias*(wide ? .54 : 1.3),'deg');
    set('light-x',50+44*x.x,'%');
    set('spot-y',34*y.x,'%');
    set('shine',Math.min(.9,gloss*.58+Math.abs(load.v)*.014));
    if(moving||time<until)frame=requestAnimationFrame(paint);
  }
  function feed(e:PointerEvent){
    const enter=e.type==='pointerenter',press=e.type==='pointerdown';
    if(enter||press)box=button.getBoundingClientRect();
    const leave=e.type==='pointerleave'||e.type==='pointercancel';
    over=!leave&&e.pointerType!=='touch';
    if(press){
      down=true;
      // Ensure a brief tap still has a visible contact, even between paints.
      until=performance.now()+52;
    } else if(leave||e.type==='pointerup'||!(e.buttons&1))down=false;
    if(e.type==='pointercancel')until=0;
    const unit=(n:number)=>Math.max(-1,Math.min(1,n*2-1));
    if(!leave){
      px=unit((e.clientX-box.left)/(box.width||1));
      py=unit((e.clientY-box.top)/(box.height||1));
    }
    if(!frame){last=performance.now();frame=requestAnimationFrame(paint);}
  }
  function keystroke(e:KeyboardEvent){
    down=e.type==='keydown';
    px=py=0;
    if(down)until=performance.now()+68;
    if(!frame){last=performance.now();frame=requestAnimationFrame(paint);}
  }
  return {feed,reset,keystroke};
}

export function bindCardKeys(root: HTMLElement, reduced: MediaQueryList) {
  const events=new AbortController();
  const active=new Map<HTMLButtonElement,ReturnType<typeof follow>>();
  const clear=()=>{
    for(const key of active.values())key.reset();
    active.clear();
  };
  function handle(e:PointerEvent|KeyboardEvent) {
    if(reduced.matches||!(e.target instanceof Element))return;
    if(e instanceof KeyboardEvent){
      if(e.repeat||e.isComposing||(e.key!=='Enter'&&e.key!==' '))return;
    } else if(!e.isPrimary)return;
    const button=e.target.closest<HTMLButtonElement>(keys);
    if(!button||!root.contains(button))return;
    if((e.type==='pointerenter'||e.type==='pointerleave')&&e.target!==button)return;
    if(e instanceof PointerEvent && e.type==='pointerdown'&&e.button!==0)return;
    let key=active.get(button);
    if(!key){
      if(button.disabled||button.ariaDisabled==='true'||!['pointerenter','pointermove','pointerdown','keydown'].includes(e.type))return;
      for(const [el,old] of active)if(!root.contains(el)){old.reset();active.delete(el);}
      key=follow(button);
      active.set(button,key);
    }
    if(e instanceof KeyboardEvent)key.keystroke(e);
    else key.feed(e);
  }
  const {signal}=events;
  for(const name of ['pointerenter','pointermove','pointerdown','pointerleave','pointerup','pointercancel','keydown','keyup'] as const){
    root.addEventListener(name,handle,{capture:true,passive:true,signal});
  }
  root.addEventListener('focusout',e=>{
    if(e.target instanceof HTMLButtonElement)active.get(e.target)?.reset();
  },{signal});
  window.addEventListener('blur',clear,{signal});
  document.addEventListener('visibilitychange',clear,{signal});
  reduced.addEventListener('change',clear,{signal});
  return ()=>{events.abort();clear();};
}
