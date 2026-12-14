import type {KeyboardEvent} from 'react';

// Use card positions instead of a fixed column count. A group can end mid-row.
// Pin, flag and retry keep their normal tab order and activation keys.
export function moveCatalogFocus(event:KeyboardEvent<HTMLElement>){
 const key=event.key;
 if(event.defaultPrevented||event.nativeEvent.isComposing||event.altKey||event.metaKey||event.ctrlKey||event.shiftKey||
    !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(key))return;
 const buttons=[...event.currentTarget.querySelectorAll<HTMLButtonElement>('.project-catalog-open:enabled')];
 const index=buttons.indexOf(event.target as HTMLButtonElement);
 if(index<0)return;
 let next:HTMLButtonElement|undefined;
 if(key==='Home'||key==='End')next=key==='Home'?buttons[0]:buttons.at(-1);
 else if(key==='ArrowLeft'||key==='ArrowRight')next=buttons[index+(key==='ArrowRight'?1:-1)];
 else {
  const step=key==='ArrowDown'?1:-1;
  const bounds=(button:HTMLButtonElement)=>(button.closest('.project-catalog-card')??button).getBoundingClientRect();
  const current=bounds(buttons[index]);
  let row:number|undefined,offset=Infinity;
  for(let i=index+step;buttons[i];i+=step){
   const rect=bounds(buttons[i]);
   if(rect.top===current.top)continue;
   if(row!==undefined&&rect.top!==row)break;
   row=rect.top;
   const dx=Math.abs(rect.left-current.left);
   if(dx<offset){next=buttons[i];offset=dx;}
  }
 }
 event.preventDefault();
 if(next){
  next.focus({preventScroll:true});
  (next.closest('.project-catalog-card')??next).scrollIntoView({block:'nearest',inline:'nearest'});
 }
}
