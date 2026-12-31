import {useTagPositions} from '../primitives/transfer';
import {forwardRef,useEffect,useId,useLayoutEffect,useRef,useState,type InputHTMLAttributes,type HTMLAttributes,type ButtonHTMLAttributes,type ReactNode} from 'react';
import {useValue,useElementRef,useFormReset,cx} from '../primitives/state';
import {AnchoredLayer} from '../primitives/layer';
import {FieldShell,TextField,TextArea,Checkbox,type TextAreaProps,type FieldPresentation,type ChoiceOption} from './inputs';
import {Button} from '../button';
import './extended-inputs.css';
export interface TagsInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>,'size'|'value'|'defaultValue'|'onChange'>,FieldPresentation {value?:readonly string[];defaultValue?:readonly string[];onValueChange?:(value:string[])=>void;options?:readonly ChoiceOption[];maxTags?:number;allowCustom?:boolean}
export const TagsInput=forwardRef<HTMLInputElement,TagsInputProps>(function TagsInput({value,defaultValue=[],onValueChange,options=[],maxTags=Infinity,allowCustom=true,label,description,error,variant='outlined',status='default',size='medium',id:providedId,name,className='',...props},ref){
 const generated=useId(),id=providedId??generated,[current,setCurrent,reset]=useValue<readonly string[]>(value,defaultValue,v=>onValueChange?.([...v])),[draft,setDraft]=useState(''),[open,setOpen]=useState(false),[active,setActive]=useState(-1),[duplicate,markDuplicate]=useState(''),[feedback,setFeedback]=useState('');const anchor=useRef<HTMLDivElement>(null),[input,assign]=useElementRef(ref),composing=useRef(false);
 useTagPositions(anchor,current);
 useFormReset(input,value===undefined,()=>{reset();setDraft('');setOpen(false);setFeedback('');},props.form);
 useEffect(()=>{
   if(!duplicate)return;
   const view=anchor.current?.ownerDocument.defaultView;
   if(!view)return;
   const timer=view.setTimeout(()=>markDuplicate(''),720);
   return()=>view.clearTimeout(timer);
 },[duplicate]);
 const suggestions=current.length>=maxTags?[]:options.filter(o=>!current.includes(o.value)&&o.label.toLocaleLowerCase().includes(draft.toLocaleLowerCase()));
 const add=(raw:string)=>{if(props.disabled||props.readOnly)return;const text=raw.trim();if(!text)return;const option=options.find(o=>o.value===text||o.label===text);if((!allowCustom&&!option)||option?.disabled){setFeedback('请选择有效选项');return;}const next=option?.value??text;if(current.includes(next)){markDuplicate(next);setFeedback('该项已存在');setDraft('');return;}if(current.length>=maxTags){setFeedback(`最多选择 ${maxTags} 项`);return;}setCurrent([...current,next]);setDraft('');
   // Keep the combobox active for the next pick, including a filtered result.
   setOpen(current.length+1<maxTags);setActive(-1);setFeedback('');
   input.current?.focus({preventScroll:true});};
 return <FieldShell {...{id,label,description,error,variant,status}}><div ref={anchor} className="ksf-tags-anchor"><div className="ksf-tags-input" data-size={size} data-disabled={props.disabled||undefined} data-invalid={!!error||undefined}>{current.map(tag=><span key={tag} className="ksf-input-tag" data-duplicate={tag===duplicate||undefined}><span>{options.find(o=>o.value===tag)?.label??tag}</span><button type="button" aria-label={`移除${tag}`} disabled={props.disabled||props.readOnly} onMouseDown={e=>e.preventDefault()} onClick={()=>{setCurrent(current.filter(v=>v!==tag));input.current?.focus();}}><svg aria-hidden="true" focusable="false" width="10" height="10" viewBox="0 0 10 10"><path d="M2.5 2.5l5 5m0-5-5 5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg></button></span>)}<input {...props} ref={assign} id={id} className={cx('ksf-tags-draft',className)} value={draft} role="combobox" aria-autocomplete="list" aria-controls={`${id}-suggestions`} aria-expanded={open&&suggestions.length>0} aria-activedescendant={open&&suggestions[active]?`${id}-choice-${active}`:undefined} aria-invalid={!!error||status==='error'||undefined} aria-describedby={[props['aria-describedby'],description?`${id}-help`:'',error?`${id}-error`:''].filter(Boolean).join(' ')||undefined} onCompositionStart={event=>{composing.current=true;props.onCompositionStart?.(event);}} onCompositionEnd={event=>{composing.current=false;props.onCompositionEnd?.(event);}} onChange={event=>{setDraft(event.target.value);setOpen(true);setActive(-1);}} onClick={event=>{props.onClick?.(event);if(!event.defaultPrevented)setOpen(true);}}
 onFocus={event=>{setOpen(true);props.onFocus?.(event);}} onKeyDown={event=>{props.onKeyDown?.(event);if(event.defaultPrevented||event.nativeEvent.isComposing||event.nativeEvent.keyCode===229||composing.current)return;if(event.key==='Enter'){event.preventDefault();const choice=open?suggestions[active]:undefined;if(choice&&!choice.disabled)add(choice.value);else add(draft);}else if((event.key==='ArrowDown'||event.key==='ArrowUp')&&suggestions.length){event.preventDefault();setOpen(true);const step=event.key==='ArrowDown'?1:-1,start=active>=0?active:step>0?-1:0;for(let n=1;n<=suggestions.length;n++){const at=((start+step*n)%suggestions.length+suggestions.length)%suggestions.length;if(!suggestions[at].disabled){setActive(at);break;}}}else if(event.key==='Backspace'&&!draft&&!props.readOnly){setCurrent(current.slice(0,-1));}else if(event.key==='Escape'&&open&&suggestions.length){setOpen(false);setActive(-1);event.stopPropagation();}else if(event.key==='Tab')setOpen(false);}}/></div>
 <AnchoredLayer anchor={anchor} open={open&&suggestions.length>0&&!props.disabled&&!props.readOnly} onClose={()=>{setOpen(false);setActive(-1);}} matchWidth role="listbox" aria-label={`${label??'标签'}选项`} id={`${id}-suggestions`} className="ksf-listbox">{suggestions.map((option,index)=><button key={option.value} type="button" role="option" id={`${id}-choice-${index}`} aria-selected={false} tabIndex={-1} disabled={option.disabled} data-active={active===index||undefined} className="ksf-option" onMouseDown={e=>e.preventDefault()} onClick={()=>add(option.value)}>{option.label}</button>)}</AnchoredLayer></div>{name&&current.map(tag=><input key={tag} type="hidden" name={name} value={tag} disabled={props.disabled}/>)}{feedback&&<span className="ksf-field-help" role="status">{feedback}</span>}</FieldShell>;
});
export {Mentions} from './mentions-control';
export type {MentionsProps} from './mentions-control';
export {Transfer} from './transfer-control';
export type {TransferProps,TransferListContext} from './transfer-control';
export {Cascader} from './cascader-control';
export type {CascaderProps,CascadeOption} from './cascader-control';
export {TreeSelect} from './tree-select-control';
export type {TreeSelectProps} from './tree-select-control';
