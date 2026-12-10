import {forwardRef,useCallback,useEffect,useSyncExternalStore,type ButtonHTMLAttributes,type CSSProperties} from 'react';
import {Button} from './button';
import {Tooltip} from './tooltip';
import {useMotionActivity} from './motion-activity';
import {FramerAIStars,framerAIStarPaths} from './framer-ai-stars';
import type {CodexChatController,CodexChatEntry,CodexChatRequest} from './controllers/codex-chat-controller';
import './codex-chat-button.css';

export type CodexChatButtonSize='xxs'|'xs'|'s'|'m'|'l';
export type CodexChatButtonPresentation='icon'|'label';
export interface CodexChatButtonProps<T=CodexChatRequest> extends Omit<ButtonHTMLAttributes<HTMLButtonElement>,'onClick'|'children'|'size'> {
  controller:CodexChatController<T>;
  contextKey:string;
  prepare:()=>T|Promise<T>;
  contextSummary:string;
  beforeActivate?:()=>boolean|Promise<boolean>;
  size?:CodexChatButtonSize;
  presentation?:CodexChatButtonPresentation;
  touchTarget?:boolean;
  label?:string;
}
const idle:CodexChatEntry=Object.freeze({busy:false,status:'idle',message:'',threadId:null});
function useEntry<T>(controller:CodexChatController<T>,key:string){return useSyncExternalStore(controller.subscribe,controller.getSnapshot,controller.getSnapshot).entries[key]??idle;}

/** Always creates a new context chat; unknown outcomes reconcile the old request. */
function CodexChatButtonInner<T>({controller,contextKey,prepare,contextSummary,beforeActivate,size='m',presentation='icon',touchTarget=false,label='Agent召唤',disabled,className='',style,title,...props}:CodexChatButtonProps<T>,ref:React.ForwardedRef<HTMLButtonElement>){
  const state=useEntry(controller,contextKey),unknown=state.status==='unknown',action=unknown?'核对Agent召唤结果':'Agent召唤';
  const activity=useMotionActivity<HTMLSpanElement>({pauseWhenInactive:!state.busy});
  const iconRef=useCallback((node:HTMLSpanElement|null)=>{activity.ref.current=node;},[activity.ref]);
  useEffect(()=>{void controller.restore(contextKey);},[controller,contextKey]);
  const description=contextSummary.trim();if(!description)throw Error('CodexChatButton需要明确的contextSummary。');
  return <Tooltip placement="bottom" content={<span className="ksf-codex-chat-tooltip"><strong>{action}</strong><span>{description}</span>{state.message&&<span>{state.message}</span>}</span>}>
    <Button {...props} ref={ref} variant="text" wave={false} disabled={disabled||state.busy} aria-busy={state.busy||undefined} aria-label={props['aria-label']??action+'：'+description} title={title} className={`ksf-codex-chat-button ${className}`.trim()} style={style} data-codex-size={size} data-codex-presentation={presentation} data-codex-status={state.status} data-codex-busy={state.busy||undefined} data-codex-motion={activity.active||undefined} data-codex-touch={touchTarget||undefined} onClick={()=>void controller.launch(contextKey,prepare,beforeActivate)}>
      <span className="ksf-codex-chat-face" aria-hidden="true"><span className="ksf-codex-chat-highlight"/></span>
      <span className="ksf-codex-chat-dust" aria-hidden="true">{[[-22,-8],[18,-19],[26,9],[-11,25],[-28,16],[10,28]].map(([x,y],index)=><svg key={index} viewBox="0 0 12 13" style={{'--dust-x':x+'px','--dust-y':y+'px','--dust-delay':index*-.37+'s'} as CSSProperties}><path d={framerAIStarPaths[0]}/></svg>)}</span>
      <span ref={iconRef} className="ksf-codex-chat-icon" aria-hidden="true"><FramerAIStars/>{unknown&&<span className="ksf-codex-chat-attention"/>}</span>
      {presentation==='label'&&<span className="ksf-codex-chat-label">{unknown?'核对召唤结果':label}</span>}
    </Button>
  </Tooltip>;
}
export const CodexChatButton=forwardRef(CodexChatButtonInner) as <T=CodexChatRequest>(props:CodexChatButtonProps<T>&{ref?:React.ForwardedRef<HTMLButtonElement>})=>React.ReactElement;

export interface CodexChatStatusProps<T=CodexChatRequest> {controller:CodexChatController<T>;contextKey:string;className?:string;layout?:'wrap'|'inline'}
/** Use inline for a fixed-height status bar; wrap keeps full messages below headers. */
export function CodexChatStatus<T>({controller,contextKey,className='',layout='wrap'}:CodexChatStatusProps<T>){
  const state=useEntry(controller,contextKey);if(!state.message)return null;
  return <span className={`ksf-codex-chat-status ${className}`.trim()} data-layout={layout} data-error={state.status==='failed'||state.status==='unknown'||undefined} role="status" aria-live="polite"><span className="ksf-codex-chat-status-message" title={state.message}>{state.message}</span>{state.threadId&&<Button size="small" variant="text" wave={false} disabled={state.busy} aria-label="打开刚创建的聊天" title="打开刚创建的聊天" onClick={()=>void controller.openLast(contextKey)}>{layout==='inline'?'打开聊天':'打开刚创建的聊天'}</Button>}</span>;
}

/** Product-facing name; CodexChatButton remains a compatible export. */
export const AgentSummonButton=CodexChatButton;
export type AgentSummonButtonProps<T=CodexChatRequest>=CodexChatButtonProps<T>;
export type AgentSummonButtonSize=CodexChatButtonSize;
export type AgentSummonButtonPresentation=CodexChatButtonPresentation;
