import {useLayoutEffect,type RefObject} from 'react';

// Hover is transient paint state. Keep group IDs and geometry local to the
// two surfaces so crossing a label never rebuilds the previews or layout plan.
export function usePreviewHighlight(trigger:RefObject<HTMLElement|null>,gallery:RefObject<HTMLElement|null>,
  open:boolean,groups:readonly unknown[],current:string,width:number){
  useLayoutEffect(()=>{
    const strip=trigger.current,panel=gallery.current;
    if(!strip)return;
    const tabs=new Map<string,HTMLElement>(),tiles=new Map<string,HTMLElement>();
    strip.querySelectorAll<HTMLElement>('.work-tab').forEach(tab=>tabs.set(tab.dataset.group!,tab));
    panel?.querySelectorAll<HTMLElement>('.work-tile').forEach(tile=>tiles.set(tile.closest<HTMLElement>('[data-group]')!.dataset.group!,tile));
    let linked='';
    const update=(id:string,fromStrip:boolean)=>{
      if(id===linked)return;
      const tab=tabs.get(id),tile=tiles.get(id);
      const center=tab?tab.offsetLeft+tab.offsetWidth/2:0;
      if(fromStrip&&tile&&panel&&panel.scrollHeight>panel.clientHeight)tile.scrollIntoView({block:'nearest'});
      tabs.get(linked)?.removeAttribute('data-linked');
      tiles.get(linked)?.removeAttribute('data-linked');
      linked=id;
      if(tab){
        tab.dataset.linked='true';
        strip.style.setProperty('--tab-center',center+'px');
        strip.dataset.tracking='true';
      }else strip.removeAttribute('data-tracking');
      if(tile)tile.dataset.linked='true';
    };
    const over=(e:PointerEvent)=>{
      if(e.pointerType==='touch'||e.buttons)return;
      update((e.target as Element).closest<HTMLElement>('[data-group]')?.dataset.group??'',e.currentTarget===strip);
    };
    const leave=()=>update('',false);
    for(const node of [strip,panel]){
      node?.addEventListener('pointerover',over);
      node?.addEventListener('pointerleave',leave);
    }
    // The portal mounts after the pointer has already entered the strip.
    const hovered=strip.querySelector<HTMLElement>('.work-tab:hover');
    update(hovered?.dataset.group??panel?.querySelector<HTMLElement>('[data-group]:hover')?.dataset.group??'',!!hovered);
    return ()=>{
      leave();
      for(const node of [strip,panel]){
        node?.removeEventListener('pointerover',over);
        node?.removeEventListener('pointerleave',leave);
      }
    };
  },[trigger,gallery,open,groups,current,width]);
}
