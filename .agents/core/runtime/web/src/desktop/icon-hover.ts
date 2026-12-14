// Measurements come from stationary hit targets. Only their artwork moves.
type Aim = { lift:number; x:number; y:number };
type Pose = { value:Aim; velocity:Aim; target:Aim };
const rest=():Aim=>({lift:0,x:0,y:0});
const unit=(n:number)=>Math.max(-1,Math.min(1,n));

export function iconAim(dx:number,dy:number,size:number,dock:boolean):Aim {
  const x=unit(2*dx/size), y=unit(2*dy/size);
  // A smooth shoulder lets the next key take over even in the gap.
  const t=dock?Math.min(1,Math.abs(dx)/(size*1.6)):0;
  const lift=1-t*t*(3-2*t);
  return {lift,x:x*lift,y:y*lift};
}

// Keep velocity through a reversal. Substeps keep the spring stable on slow frames.
export function stepIcon(p:Pose,seconds:number) {
  let moving=false;
  const steps=Math.max(1,Math.ceil(seconds*240)), dt=seconds/steps;
  for(const axis of ['lift','x','y'] as const){
    let v=p.velocity[axis], q=p.value[axis];
    const goal=p.target[axis];
    for(let i=0;i<steps;i++){
      v+=((goal-q)*940-v*49)*dt;
      q+=v*dt;
    }
    if(Math.abs(goal-q)<.001 && Math.abs(v)<.025){q=goal;v=0;}
    else moving=true;
    p.velocity[axis]=v;
    p.value[axis]=q;
  }
  return moving;
}

export function installIconHover(grid:HTMLElement){
  const shell=grid.closest('.summit-desktop');
  const dock=shell?.querySelector<HTMLElement>('.os-dock');
  if(!shell||!dock)return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const poses=new Map<HTMLElement,Pose>();
  let pending:PointerEvent|null=null;
  let frame=0, last=0;
  const clear=(face:HTMLElement)=>{
    face.removeAttribute('data-icon-hover');
    for(const key of ['--hover-lift','--hover-x','--hover-y'])face.style.removeProperty(key);
    poses.delete(face);
  };
  const draw=(now:number)=>{
    if(pending){aimAt(pending);pending=null;}
    const dt=Math.min(.04,Math.max(0,(now-last)/1000));
    last=now;frame=0;
    let moving=false;
    for(const [face,p] of poses){
      if(!face.isConnected){clear(face);continue;}
      const active=stepIcon(p,dt);
      if(!active&&!p.target.lift){clear(face);continue;}
      moving ||= active;
      if(!face.hasAttribute('data-icon-hover'))face.setAttribute('data-icon-hover','');
      face.style.setProperty('--hover-lift',String(Math.max(0,p.value.lift)));
      face.style.setProperty('--hover-x',String(p.value.x));
      face.style.setProperty('--hover-y',String(p.value.y));
    }
    if(moving)frame=requestAnimationFrame(draw);
  };
  const play=()=>{
    if(frame||(!pending&&!poses.size))return;
    last=performance.now();
    frame=requestAnimationFrame(draw);
  };
  const reset=()=>{
    cancelAnimationFrame(frame);frame=0;pending=null;
    for(const face of poses.keys())clear(face);
  };
  const leave=()=>{
    pending=null;
    for(const p of poses.values())p.target=rest();
    play();
  };
  const target=(button:HTMLElement,event:PointerEvent,tray:boolean)=>{
    const r=button.getBoundingClientRect();
    if(!r.width)return;
    const aim=iconAim(event.clientX-r.left-r.width/2,event.clientY-r.top-r.height/2,r.width,tray);
    if(!aim.lift)return;
    const face=button.querySelector<HTMLElement>('.desktop-layer-anchor,.desktop-icon');
    if(!face)return;
    const pose=poses.get(face);
    if(pose)pose.target=aim;
    else poses.set(face,{value:rest(),velocity:rest(),target:aim});
  };
  // Read the last sample once per frame, before any style writes.
  const aimAt=(event:PointerEvent)=>{
    for(const p of poses.values())p.target=rest();
    const el=event.target as Element;
    if(grid.contains(el)){
      const button=el.closest<HTMLElement>('.application-shortcut-launch:not([aria-disabled=true])');
      if(button&&!shell.classList.contains('is-editing'))target(button,event,false);
    }else if(dock.contains(el)&&!el.closest('.is-sorting')){
      const rail=el.closest('.dock-applications');
      if(rail){
        for(const button of rail.querySelectorAll<HTMLElement>('.dock-item:not(.is-dragging,.is-settling,[aria-expanded=true])')){
          target(button,event,true);
        }
      }else{
        const button=el.closest<HTMLElement>('.dock-item:not([aria-expanded=true])');
        if(button)target(button,event,false);
      }
    }
  };
  const move=(event:PointerEvent)=>{
    if(event.pointerType==='touch'||event.buttons||reduced.matches)return;
    if(!poses.size && event.currentTarget===grid && !(event.target as Element).closest('.application-shortcut-launch'))return;
    pending=event;
    play();
  };
  const controller=new AbortController();
  const options={signal:controller.signal,passive:true};
  for(const region of [grid,dock]){
    region.addEventListener('pointermove',move,options);
    region.addEventListener('pointerleave',leave,options);
    region.addEventListener('pointercancel',leave,options);
    region.addEventListener('pointerdown',leave,{...options,capture:true});
    region.addEventListener('scroll',leave,{...options,capture:true});
  }
  window.addEventListener('blur',reset,options);
  reduced.addEventListener('change',reset,options);
  return ()=>{controller.abort();reset();};
}
