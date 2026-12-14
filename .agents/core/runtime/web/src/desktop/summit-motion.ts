import type {PointerEvent} from 'react';

// The key never captures the pointer. Releasing outside it, switching windows
// or cancelling a gesture must leave the next keyboard press centred.
const capSelector = [
  '.status-left .ksf-system-trigger',
  '.summit-actions button', '.summit-apply', '.summit-swap',
  '.desktop-actions>button', '.os-dock .taskbar-tools .dock-item',
].join(',');

// Long keys need a smaller angular throw to keep the travel at their ends
// close to that of a 32px cap. Touch contacts may extend beyond the bounds.
export function keyPose(localX:number,localY:number,width:number,height:number) {
  const x=Math.min(1,Math.max(0,localX/width));
  const y=Math.min(1,Math.max(0,localY/height));
  return {
    pitch:3-6*y,
    yaw:(x-.5)*Math.min(6,210/width),
    light:((1-x)*80+10)+'% '+((1-y)*80+10)+'%',
  };
}

export function pressKey(event:PointerEvent<HTMLDivElement>) {
  if (!event.isPrimary || event.button!==0 || !(event.target instanceof Element)) return;
  const cap=event.target.closest<HTMLButtonElement>(capSelector);
  if (!cap || cap.disabled || !event.currentTarget.contains(cap) ||
      matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const {left,top,width,height}=cap.getBoundingClientRect();
  if (!width || !height) return;
  const pose=keyPose(event.clientX-left,event.clientY-top,width,height);
  cap.style.setProperty('--cap-x',pose.pitch+'deg');
  cap.style.setProperty('--cap-y',pose.yaw+'deg');
  cap.style.setProperty('--cap-light',pose.light);
  cap.dataset.summitPressed='';
  const {pointerId}=event;
  const clear=(e:Event)=>{
    // Moving focus from a neighbouring button also fires a captured blur.
    if(e.type==='blur' && e.target!==window)return;
    if(e instanceof PointerEvent && e.pointerId!==pointerId)return;
    delete cap.dataset.summitPressed;
    for(const name of ['--cap-x','--cap-y','--cap-light']) cap.style.removeProperty(name);
    controller.abort();
  };
  const controller=new AbortController();
  for(const name of ['pointerup','pointercancel','blur','pagehide']) {
    window.addEventListener(name,clear,{capture:true,signal:controller.signal});
  }
}

export function landTile(grid:HTMLElement|null,id:string) {
  if (!grid || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const tile=grid.querySelector<HTMLElement>(`[data-card-instance="${CSS.escape(id)}"]`);
  const surface=tile?.querySelector<HTMLElement>('.desktop-card-visual,.summit-clock,.ksf-app-icon-visual');
  if(!surface)return;
  // RGL owns position, the surface owns depth. A second drop supersedes the first.
  for (const animation of surface.getAnimations()) if(animation.id==='desk-land')animation.cancel();
  const dip=surface.classList.contains('ksf-app-icon-visual') ? .945 : .988;
  surface.animate([{scale:String(dip),translate:'0 1px'},{scale:'1.005',translate:'0 -.5px',offset:.63},
    {scale:'1',translate:'0 0'}],{id:'desk-land',duration:240,easing:'cubic-bezier(.22,.75,.32,1)'});
}
