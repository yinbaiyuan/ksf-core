import {useEffect,useId,useState,type Ref} from 'react';
import {Settings} from 'lucide-react';
import {useInstanceName} from '../instance-preferences';
import {SummitWordmark} from './summit-menu-art';

export function SystemMenu({ open, expanded, anchor }: { open: () => void; expanded: boolean; anchor: Ref<HTMLButtonElement> }) {
  const name=useInstanceName(), hintId=useId();
  const [hint,setHint]=useState<'waiting'|'visible'|null>(null);
  useEffect(()=>{document.title=name+' · KSF工作台';},[name]);
  useEffect(()=>{
    if(!hint)return;
    const timer=hint==='waiting'?setTimeout(()=>setHint('visible'),380):undefined;
    const cancel=()=>setHint(null);
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')cancel();};
    document.addEventListener('keydown',escape);
    window.addEventListener('blur',cancel);
    return ()=>{clearTimeout(timer);document.removeEventListener('keydown',escape);window.removeEventListener('blur',cancel);};
  },[hint]);
  const visible=hint==='visible'&&!expanded;
  return <button ref={anchor} type="button" className="ksf-system-trigger" aria-label="KSF 系统设置"
    aria-haspopup="dialog" aria-expanded={expanded} aria-describedby={visible?hintId:undefined}
    onPointerEnter={e=>{if(e.pointerType==='mouse'&&!e.buttons)setHint('waiting');}}
    onPointerLeave={()=>setHint(null)} onPointerDown={()=>setHint(null)}
    onFocus={e=>{if(e.currentTarget.matches(':focus-visible'))setHint('visible');}} onBlur={()=>setHint(null)}
    onClick={()=>{setHint(null);open();}}>
    <SummitWordmark/>
    {visible&&<span id={hintId} className="summit-system-hint" role="tooltip"><Settings size={14} aria-hidden="true"/>系统设置<small>{name}</small></span>}
  </button>;
}
