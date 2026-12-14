import {validIconMotion,type IconMotion,type IconTrack} from '../../../../applications/sdk/src/shared/icon-motion.js';

// Only the installed release owns this declaration. Do not read a store
// candidate (or use a previous version's motion if this one opts out).
export function resolveMotion(declared:unknown,legacy?:unknown):IconMotion|undefined {
  const value=declared===undefined?legacy:declared;
  return validIconMotion(value)?value:undefined;
}

export const percent=(n:number)=>n*100/144+'%';
export function keyframes(track:IconTrack & {trail?:number},vector=false):Keyframe[]{
  const moves=track.frames.some(p=>p.x||p.y||p.rotate||p.scale!==undefined && p.scale!==1);
  return track.frames.map(({x=0,y=0,rotate=0,scale=1,opacity=1,draw=1})=>({
    ...(moves?{transform:'translate('+percent(x)+','+percent(y)+') rotate('+rotate+'deg) scale('+scale+')'}:{}),
    opacity,
    // Move a finite highlight all the way off the end instead of painting
    // a permanent stripe. Hide the round caps at both endpoints.
    ...(vector?{strokeDashoffset:track.trail ? track.trail+.06-(1.12+track.trail)*draw : 1-draw}:{}),
    easing:track.trail?'linear':'cubic-bezier(.33,0,.2,1)'
  }));
}

// One coherent timeline. Only start the compositor for the actual target,
// never its Dock neighbours. Reverse each track at its current position.
export function attachIconMotion(root:HTMLElement,motion:IconMotion){
  const button=root.closest<HTMLElement>('.application-shortcut-launch,.launcher-application,[data-dock-app],.background-app-menu summary');
  if(!button||!root.animate)return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const abort=new AbortController(),options={signal:abort.signal};
  let animations:Animation[]=[],hover=false,focus=false,forward=false;
  const clear=()=>{
    for(const a of animations){a.onfinish=null;a.cancel();}
    animations=[];
    delete root.dataset.playing;
  };
  const reset=()=>{hover=focus=false;clear();};
  const play=(node:Element,track:IconTrack,vector=false)=>{
    const a=node.animate(keyframes(track,vector),{duration:motion.duration,fill:'both'});
    animations.push(a);
  };
  const update=()=>{
    if(reduced.matches||button.closest('.is-editing,.is-sorting,.is-dragging,.is-settling,[aria-disabled=true],:disabled,.no-host-motion,.application-launcher[data-motion=false]')){
      reset();return;
    }
    const active=hover||focus;
    if(animations.length){
      // reverse() may still have a pending rate update in this frame.
      // Reversing a zero-time animation would jump to its last frame.
      if(active===forward)return;
      if(!active && Number(animations[0].currentTime??0)<=0){clear();return;}
      forward=active;
      for(const a of animations)a.reverse();
      return;
    }
    if(!active)return;
    forward=true;
    root.dataset.playing='';
    if(motion.body)play(root.querySelector('.icon-body')!,motion.body);
    if(motion.piece)play(root.querySelector('.icon-piece')!,motion.piece);
    root.querySelectorAll('path[data-track]').forEach((path,i)=>play(path,motion.paths![i],true));
    animations[0].onfinish=()=>{if(!hover&&!focus)clear();};
  };
  button.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch'&&!e.buttons){hover=true;update();}},options);
  button.addEventListener('pointerleave',()=>{hover=false;update();},options);
  button.addEventListener('focus',()=>{focus=button.matches(':focus-visible');update();},options);
  button.addEventListener('blur',()=>{focus=false;update();},options);
  button.addEventListener('pointercancel',reset,options);
  button.addEventListener('pointerdown',()=>{hover=focus=false;update();},options);
  window.addEventListener('blur',reset,options);
  reduced.addEventListener('change',reset,options);
  return ()=>{abort.abort();clear();};
}
