import React,{useEffect,useRef} from 'react';
import {useWindowContext} from '@ksf/sdk/window-context';
import {useApp} from './state';
/** Return immediately from a shortcut so distinct key presses join our serial intent queue. */
export function HistoryCommands(){const a=useApp(),context=useWindowContext(),live=useRef(a);live.current=a;
 useEffect(()=>{const commands=context.commands,overlays=context.overlays;if(!commands)return;let handles:any[]=[];
  const register=()=>{handles.forEach(h=>h.dispose());const top=overlays?.getSnapshot?.().at(-1),scope=top?{kind:'overlay' as const,layer:top.token}:{kind:'window' as const};handles=(['undo','redo'] as const).map(direction=>commands.register({id:'time.'+direction,label:direction==='undo'?'撤销':'重做',shortcut:direction==='undo'?'Primary+Z':'Primary+Shift+Z',scope,allowEditable:false,repeat:false,execute:()=>{void live.current.runHistory(direction);}}));};register();const stop=overlays?.subscribe?.(register);return()=>{stop?.();handles.forEach(h=>h.dispose());};
 },[context.commands,context.overlays]);
 // Standalone previews have no host command service; the listener remains inside this app's owner.
 useEffect(()=>{if(context.commands)return;const key=(event:KeyboardEvent)=>{const el=event.target as HTMLElement;if(!(event.metaKey||event.ctrlKey)||event.altKey||event.isComposing||event.keyCode===229||event.repeat||event.defaultPrevented||event.key.toLowerCase()!=='z'||el?.closest('input,textarea,select,[contenteditable="true"]'))return;const root=live.current.sdk.getSnapshot?.().root?.current||document.querySelector('.omni-app');if(!root||!root.contains(el)&&!el.closest('.overlay-skin'))return;event.preventDefault();event.stopPropagation();void live.current.runHistory(event.shiftKey?'redo':'undo');};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);},[context.commands]);return null;}
