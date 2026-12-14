import {forwardRef,useCallback,useId,useLayoutEffect,useRef,useState,type HTMLAttributes,type ReactNode} from 'react';
import {allocateSplit,resizeSplitPair,type SplitConstraint} from './layout/split-model';
import {useWindowContext} from './window-context';
import {ControlIcon} from './primitives/control-icons';
import './layout/split.css';
export interface SplitPanel extends SplitConstraint {id:string;label:string;content:ReactNode;collapsible?:boolean}
export interface SplitViewProps extends Omit<HTMLAttributes<HTMLDivElement>,'children'> {
  panels:readonly SplitPanel[];orientation?:'horizontal'|'vertical';sizes?:readonly number[];defaultSizes?:readonly number[];
  onSizesChange?:(sizes:number[])=>void;collapsed?:readonly string[];defaultCollapsed?:readonly string[];onCollapsedChange?:(ids:string[])=>void;disabled?:boolean;resizeMode?:'live'|'deferred';collapseButtons?:'auto'|'visible'|'hidden';
}
/** Relative sizes remain application state; constraints are pixels in the current container. */
export const SplitView=forwardRef<HTMLDivElement,SplitViewProps>(function SplitView({panels,orientation='horizontal',sizes,defaultSizes,onSizesChange,collapsed,defaultCollapsed=[],onCollapsedChange,disabled=false,resizeMode='live',collapseButtons='auto',className='',onFocusCapture,...props},ref){
  if(panels.length<2||new Set(panels.map(p=>p.id)).size!==panels.length||panels.some(p=>!p.label.trim()||!p.id||!Number.isFinite(p.minSize??80)||(p.minSize??80)<0||p.maxSize!==undefined&&(!Number.isFinite(p.maxSize)||p.maxSize<(p.minSize??80))))throw new Error('SplitView需要至少两个有唯一id、名称和有效尺寸约束的面板。');
  if((sizes??defaultSizes)?.some(v=>!Number.isFinite(v)||v<0))throw new Error('SplitView sizes使用非负比例数。');
  const topology=JSON.stringify(panels.map(p=>p.id));
  const id=useId(),context=useWindowContext(),root=useRef<HTMLDivElement>(null),handles=useRef(new Map<number,HTMLDivElement>()),paneElements=useRef(new Map<string,HTMLDivElement>()),lastFocus=useRef<HTMLElement|null>(null);
  const [internalSizes,setInternalSizes]=useState<readonly number[]>(defaultSizes??panels.map(()=>1)),[internalCollapsed,setInternalCollapsed]=useState<readonly string[]>(defaultCollapsed),[extent,setExtent]=useState(0),[dragging,setDragging]=useState(false),[preview,setPreview]=useState<{index:number;delta:number}|null>(null),pendingPixels=useRef<number[]|null>(null);
  const collapsedIds=collapsed??internalCollapsed,hidden=panels.map(p=>!!p.collapsible&&collapsedIds.includes(p.id));
  const pixels=allocateSplit(extent,sizes??internalSizes,panels,hidden),horizontal=orientation==='horizontal',unavailable=disabled||!context.active||!context.enabled;
  const drag=useRef<{index:number;pointerId:number;element:HTMLDivElement;coordinate:number;start:number[];sign:number;mode:'live'|'deferred';topology:string}|null>(null);
  const setRoot=useCallback((node:HTMLDivElement|null)=>{root.current=node;if(typeof ref==='function')ref(node);else if(ref)ref.current=node;},[ref]);
  useLayoutEffect(() => {
    const element = root.current, view = element?.ownerDocument.defaultView;
    if (!element || !view) return;
    // Percentages apply to the flex content box. clientWidth includes padding.
    const css = view.getComputedStyle(element);
    const available = horizontal
      ? element.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)
      : element.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
    setExtent(Math.max(0, available));
    const observer = new view.ResizeObserver(([entry]) => {
      if (entry) setExtent(horizontal ? entry.contentRect.width : entry.contentRect.height);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [horizontal, panels.length]);
  const update=(next:readonly number[])=>{const sum=next.reduce((a,b)=>a+b,0);const old=sizes??internalSizes,oldTotal=old.reduce((a,b)=>a+b,0)||1,hiddenShare=old.reduce((a,v,i)=>a+(hidden[i]?v:0),0)/oldTotal*100;const ratios=next.map((v,i)=>hidden[i]?(old[i]??0)/oldTotal*100:sum>0?v/sum*(100-hiddenShare):0);if(sizes===undefined)setInternalSizes(ratios);onSizesChange?.(ratios);};
  const toggle=(panelIndex:number,handleIndex:number)=>{const panel=panels[panelIndex];if(unavailable||!panel.collapsible)return;const closing=!hidden[panelIndex];if(closing&&hidden.filter(v=>!v).length<2)return;const element=paneElements.current.get(panel.id);if(closing&&element?.contains(element.ownerDocument.activeElement))handles.current.get(handleIndex)?.focus();const next=closing?[...collapsedIds,panel.id]:collapsedIds.filter(v=>v!==panel.id);if(collapsed===undefined)setInternalCollapsed(next);onCollapsedChange?.([...next]);};
  useLayoutEffect(()=>{if(!context.active||!context.enabled)return;for(let i=0;i<panels.length;i++){const element=paneElements.current.get(panels[i].id),active=element?.ownerDocument.activeElement;if(hidden[i]&&lastFocus.current&&element?.contains(lastFocus.current)&&(active===element.ownerDocument.body||element.contains(active??null)))handles.current.get(Math.min(i,panels.length-2))?.focus();}},[collapsedIds,context.active,context.enabled]);
  const end=(cancel=false)=>{const previous=drag.current;drag.current=null;setDragging(false);setPreview(null);if(previous){if(previous.mode==='deferred'){if(!cancel&&pendingPixels.current)update(pendingPixels.current);}else if(cancel&&previous.topology===topology)update(previous.start);}pendingPixels.current=null;const handle=previous?.element;if(previous&&handle?.hasPointerCapture(previous.pointerId))handle.releasePointerCapture(previous.pointerId);};
  useLayoutEffect(()=>{end(true);return()=>{const previous=drag.current,handle=previous?.element;drag.current=null;pendingPixels.current=null;if(previous&&handle?.hasPointerCapture(previous.pointerId))handle.releasePointerCapture(previous.pointerId);};},[orientation,unavailable,topology,resizeMode,collapsedIds.join('\0')]);
  return <div {...props} ref={setRoot} className={`ksf-split-view ${className}`.trim()} data-orientation={orientation} data-dragging={dragging||undefined} onFocusCapture={event=>{lastFocus.current=event.target as HTMLElement;onFocusCapture?.(event);}}>
    {panels.map((panel,index)=><div className="ksf-split-segment" key={panel.id} style={{display:'contents'}}><div ref={element=>{if(element)paneElements.current.set(panel.id,element);else paneElements.current.delete(panel.id);}} id={`${id}-panel-${index}`} role="region" aria-label={panel.label} hidden={hidden[index]} className="ksf-split-pane" style={{flexBasis:pixels[index]}}>{panel.content}</div>
      {index<panels.length-1&&<div className="ksf-split-handle-wrap" data-collapse-buttons={collapseButtons}><div ref={element=>{if(element)handles.current.set(index,element);else handles.current.delete(index);}} className="ksf-split-handle" style={preview?.index===index?{transform:horizontal?`translateX(${preview.delta}px)`:`translateY(${preview.delta}px)`,zIndex:4}:undefined} role="separator" aria-label={`调整${panel.label}与${panels[index+1].label}`} tabIndex={unavailable?-1:0} aria-orientation={horizontal?'vertical':'horizontal'} aria-controls={`${id}-panel-${index}`} aria-valuemin={0} aria-valuemax={Math.round(pixels[index]+pixels[index+1])} aria-valuenow={Math.round(pixels[index])} aria-valuetext={`${Math.round(pixels[index])} 像素`} aria-disabled={unavailable||undefined}
        onPointerDown={event=>{if(unavailable||event.button!==0||!event.isPrimary||hidden[index]||hidden[index+1])return;event.preventDefault();event.stopPropagation();event.currentTarget.focus();drag.current={index,pointerId:event.pointerId,element:event.currentTarget,coordinate:horizontal?event.clientX:event.clientY,start:pixels,mode:resizeMode,topology,sign:horizontal&&root.current&&getComputedStyle(root.current).direction==='rtl'?-1:1};event.currentTarget.setPointerCapture(event.pointerId);setDragging(true);}}
        onPointerMove={event=>{const current=drag.current;if(unavailable||current?.pointerId!==event.pointerId||current.index!==index)return;event.preventDefault();event.stopPropagation();const next=resizeSplitPair(current.start,index,((horizontal?event.clientX:event.clientY)-current.coordinate)*current.sign,panels);if(resizeMode==='deferred'){pendingPixels.current=next;setPreview({index,delta:(next[index]-current.start[index])*current.sign});}else update(next);}}
        onPointerUp={event=>{if(drag.current?.pointerId===event.pointerId){event.stopPropagation();end();}}} onPointerCancel={()=>end(true)} onLostPointerCapture={()=>{if(drag.current)end(true);}}
        onDoubleClick={()=>{if(!unavailable)update(defaultSizes??panels.map(()=>1));}}
        onKeyDown={event=>{if(unavailable||event.nativeEvent.isComposing||event.nativeEvent.keyCode===229)return;if(event.key==='Escape'&&drag.current){event.preventDefault();event.stopPropagation();end(true);return;}if(event.key==='Enter'){const target=panel.collapsible?index:panels[index+1].collapsible?index+1:-1;if(target>=0){event.preventDefault();event.stopPropagation();toggle(target,index);}return;}const forward=horizontal?'ArrowRight':'ArrowDown',back=horizontal?'ArrowLeft':'ArrowUp';if(![forward,back,'Home','End'].includes(event.key)||hidden[index]||hidden[index+1])return;event.preventDefault();event.stopPropagation();const direction=horizontal&&root.current&&getComputedStyle(root.current).direction==='rtl'?-1:1;update(resizeSplitPair(pixels,index,event.key==='Home'?-extent:event.key==='End'?extent:(event.shiftKey?40:10)*(event.key===forward?1:-1)*direction,panels));}}><span aria-hidden="true"/></div>{collapseButtons!=='hidden'&&(panel.collapsible||panels[index+1].collapsible)&&<span className="ksf-split-collapse-controls">{[index,index+1].filter(i=>panels[i].collapsible).map(i=><button type="button" key={i} data-edge={i===index?'start':'end'} disabled={unavailable||!hidden[i]&&hidden.filter(v=>!v).length<2} aria-label={`${hidden[i]?'展开':'折叠'}${panels[i].label}`} onClick={()=>toggle(i,index)}>{<ControlIcon name={horizontal?(i===index?(hidden[i]?'RightOutlined':'LeftOutlined'):(hidden[i]?'LeftOutlined':'RightOutlined')):(i===index?(hidden[i]?'DownOutlined':'UpOutlined'):(hidden[i]?'UpOutlined':'DownOutlined'))}/>}</button>)}</span>}</div>}
    </div>)}
  </div>;
});
