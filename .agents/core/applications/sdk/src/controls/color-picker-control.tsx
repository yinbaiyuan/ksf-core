import {forwardRef,useEffect,useId,useLayoutEffect,useRef,useState,type InputHTMLAttributes,type ReactNode} from 'react';
import {AnchoredLayer,type FloatingPlacement} from '../primitives/layer';
import {useWindowContext} from '../window-context';
import {useElementRef,useFormReset,useValue,cx} from '../primitives/state';
import {ColorPanel} from './color-picker-panel';
import {rgbaToHex,formatColor,colorStops,type ColorFormat,type RGBA} from './color-model';
import './color-picker.css';
function triggerColorText(color:RGBA,format:ColorFormat,alpha:boolean){const text=formatColor(color,format,alpha);return format==='rgb'?text.replace(/,\s*/g,','):text;}
export interface ColorPickerProps extends Omit<InputHTMLAttributes<HTMLInputElement>,'type'|'value'|'defaultValue'|'size'|'onChange'> {
 label?:string;value?:string;defaultValue?:string;onValueChange?:(value:string)=>void;
 presentation?:'popover'|'inline'|'native'|'swatches';alpha?:boolean;gradient?:boolean;presets?:readonly string[];
 format?:ColorFormat;defaultFormat?:ColorFormat;onFormatChange?:(format:ColorFormat)=>void;
 showValue?:boolean;clearable?:boolean;size?:'small'|'medium'|'large';panelFooter?:ReactNode;
 status?:'default'|'warning'|'error';placement?:FloatingPlacement;open?:boolean;defaultOpen?:boolean;onOpenChange?:(open:boolean)=>void;
}
export const ColorPicker=forwardRef<HTMLInputElement,ColorPickerProps>(function ColorPicker({label,value,defaultValue='#005fb8',onValueChange,presentation='popover',alpha=true,gradient=false,presets=[],format,defaultFormat='hex',onFormatChange,showValue=false,clearable=false,size='medium',panelFooter,status='default',placement='bottom-start',open:controlledOpen,defaultOpen=false,onOpenChange,className,style,id:providedId,onClick,onKeyDown,onFocus,onBlur,...props},ref){
 const generated=useId(),id=providedId??generated,context=useWindowContext(),anchor=useRef<HTMLSpanElement>(null),keyboardOpen=useRef(false),[input,assign]=useElementRef(ref),[current,setCurrent,reset]=useValue(value,defaultValue,onValueChange),[displayFormat,setDisplayFormat]=useValue(format,defaultFormat,onFormatChange),[open,setOpen]=useValue(controlledOpen,defaultOpen,onOpenChange),[present,setPresent]=useState(false),available=context.active&&context.enabled&&!props.disabled&&!props.readOnly,show=presentation==='popover'&&open&&available;
 useFormReset(input,value===undefined,()=>{reset();setOpen(false);},props.form);
 useEffect(()=>{if(!available)setOpen(false);},[available]);
 useEffect(()=>{input.current?.setCustomValidity(props.required&&!current?'请选择颜色。':'');},[props.required,current]);
 useLayoutEffect(()=>{if(!available||presentation!=='popover'){setPresent(false);return;}if(show){setPresent(true);return;}if(!present)return;const view=input.current?.ownerDocument.defaultView,media=view?.matchMedia('(prefers-reduced-motion: reduce)');if(!view||media?.matches){setPresent(false);return;}const finish=()=>{if(media?.matches)setPresent(false);},timer=view.setTimeout(()=>setPresent(false),200);media?.addEventListener('change',finish);return()=>{view.clearTimeout(timer);media?.removeEventListener('change',finish);};},[show,present,available,presentation]);
 const previousValue=useRef(current||defaultValue);if(current)previousValue.current=current;const stops=colorStops(current),color=stops.first,base=rgbaToHex(color),custom=current!==base,paint=current?(stops.gradient?`linear-gradient(${stops.angle}deg,${rgbaToHex(stops.first,true)},${rgbaToHex(stops.second,true)})`:rgbaToHex(color,true)):'transparent',text=!current?'未设置':stops.gradient?`${triggerColorText(stops.first,'rgb',stops.first.a<1)} 0%, ${triggerColorText(stops.second,'rgb',stops.second.a<1)} 100%`:displayFormat==='hex'?base.toUpperCase()+(alpha&&color.a<1?`,${Math.round(color.a*100)}%`:''):triggerColorText(color,displayFormat,alpha&&color.a<1);
 if(presentation==='swatches'&&presets.length){
  return <div className="ksf-color-picker-field">{label&&<span className="ksf-field-label">{label}</span>}
    <span role="group" aria-label={label??props['aria-label']??'选择颜色'} className={cx('ksf-paints',className)} style={style}>
    <input {...props} disabled={props.disabled} id={id} ref={assign} type="hidden" value={current}/>
    {presets.map((v,i)=><button type="button" aria-pressed={v.toLowerCase()===current.toLowerCase()} aria-label={v} title={v} key={v+i} style={{'--ksf-paint':v} as import('react').CSSProperties} disabled={!available} onClick={()=>setCurrent(v)}
      onKeyDown={e=>{if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;e.preventDefault();const index=(i+(e.key==='ArrowRight'?1:-1)+presets.length)%presets.length;e.currentTarget.parentElement?.querySelectorAll('button')[index]?.focus();setCurrent(presets[index]);}}/>)}
    </span></div>;
 }
 const panel=<ColorPanel value={current} fallbackValue={previousValue.current} onValueChange={setCurrent} alpha={alpha} gradient={gradient} presets={presets} disabled={!available} format={displayFormat} onFormatChange={setDisplayFormat} clearable={clearable} footer={panelFooter}/>;
 return <div className="ksf-color-picker-field">{label&&<label htmlFor={id} className="ksf-field-label">{label}</label>}<span ref={anchor} className={cx('ksf-color-trigger',className)} style={style} data-size={size} data-disabled={props.disabled||undefined} data-readonly={props.readOnly||undefined} data-open={show||undefined} data-status={status}>
  <span className="ksf-color-swatch" data-cleared={!current||undefined}><span style={{background:paint}}/></span>{showValue&&<span className="ksf-color-trigger-text">{text}</span>}
  <input {...props} id={id} ref={assign} name={custom?undefined:props.name} type="color" aria-label={props['aria-label']??label??'选择颜色'} aria-invalid={status==='error'||props['aria-invalid']} aria-haspopup={presentation==='popover'?'dialog':undefined} aria-expanded={presentation==='popover'?show:undefined} aria-controls={show?`${id}-panel`:undefined} value={base} onFocus={onFocus} onBlur={onBlur} onClick={event=>{onClick?.(event);const cancelled=event.defaultPrevented;if(presentation!=='native'||!available)event.preventDefault();if(!cancelled&&presentation==='popover'&&available){keyboardOpen.current=false;setOpen(!open);}}} onKeyDown={event=>{onKeyDown?.(event);if(event.defaultPrevented||event.nativeEvent.isComposing||event.nativeEvent.keyCode===229)return;if(!available){if(['Enter',' ','ArrowDown'].includes(event.key))event.preventDefault();return;}if(presentation==='popover'&&['Enter',' ','ArrowDown'].includes(event.key)){event.preventDefault();keyboardOpen.current=true;setOpen(event.key==='ArrowDown'?true:!open);}}} onChange={event=>{if(available)setCurrent(event.target.value);}}/>
  {custom&&props.name&&<input type="hidden" name={props.name} form={props.form} value={current} disabled={props.disabled}/>}
 </span>{presentation==='inline'?panel:presentation==='popover'&&<AnchoredLayer anchor={anchor} triggerRef={input} open={available&&(show||present)} onClose={()=>setOpen(false)} placement={placement} gap={12} id={`${id}-panel`} aria-label={`${label??'颜色'}面板`} aria-hidden={!show||undefined} inert={!show||undefined} data-closing={!show||undefined} autoFocus={keyboardOpen.current} className="ksf-color-popup">{panel}</AnchoredLayer>}</div>;
});
