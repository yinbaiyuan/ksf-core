import {withRefraction} from './refraction/control';
import {attachButton as mountButton} from './refraction/drivers.js';
import {DotMark,type MatrixSymbol} from './primitives/instrument';
import {contact} from './primitives/contact';
import {forwardRef, useCallback, useEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode} from 'react';
import {useWindowContext} from './window-context';
import {useElementRef} from './primitives/state';
import {useMotionActivity} from './motion-activity';
import {ControlIcon} from './primitives/control-icons';
import './button.css';

export type ButtonVariant = 'outlined' | 'solid' | 'soft' | 'text' | 'dashed';
export type ButtonTone = 'neutral' | 'primary' | 'danger';
export type ButtonSize = 'small' | 'medium' | 'large';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  tone?: ButtonTone;
  size?: ButtonSize;
  shape?: 'default' | 'round' | 'circle';
  loading?: boolean;
  fullWidth?: boolean;
  icon?: ReactNode;
  matrix?: MatrixSymbol;
  indicator?: 'dialog'|'drawer'|'popover'|'toast';
  iconPosition?: 'start' | 'end';
  wave?: boolean;
  ghost?: boolean;
  autoSpace?: boolean;
}

/** A native button. Use inside View or another public theme boundary. */
const StandardButton = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {variant = 'outlined', tone = 'neutral', size = 'medium', shape = 'default', loading = false, fullWidth = false,
    matrix, indicator, icon=matrix?<DotMark symbol={matrix}/>:undefined, iconPosition = 'start', wave = true, ghost = false, autoSpace = true, type = 'button', disabled, children, className = '', style, onClick, ...props}, ref,
) {
  const [waveKey, setWaveKey] = useState(0), context=useWindowContext(),activity=useMotionActivity<HTMLButtonElement>({enabled:loading||waveKey>0}),[,assign]=useElementRef(ref),nativeRef=useCallback((node:HTMLButtonElement|null)=>{activity.ref.current=node;return assign(node);},[assign]),sequence = useRef(0), waveWindow = useRef<Window | null>(null);
  useEffect(() => {
    if (!waveKey) return;
    const media = waveWindow.current?.matchMedia('(prefers-reduced-motion: reduce)');
    const stop = () => {if (media?.matches) setWaveKey(0);};
    media?.addEventListener('change', stop);
    const view=waveWindow.current,timer = view?.setTimeout(() => setWaveKey(current => current === waveKey ? 0 : current), 500);
    return () => {if(timer!==undefined)view?.clearTimeout(timer); media?.removeEventListener('change', stop);};
  }, [waveKey]);
  const tactile = context.active && context.enabled && !disabled && !loading && !ghost && variant!=='text' && String(props['aria-disabled'])!=='true';
  const colors = tone === 'neutral' ? {accent: 'foreground', surface: 'surface', onAccent: 'background'}
    : {accent: tone, surface: `${tone}-surface`, onAccent: 'on-primary'};
  const spaced=autoSpace&&!icon&&variant!=='text'&&typeof children==='string'&&/^[\u4e00-\u9fa5]{2}$/.test(children),content=spaced?children[0]+' '+children[1]:children;
  const adornment = icon ? <span className="ksf-button-icon" aria-hidden="true">{icon}
    {loading && <ControlIcon name="LoadingOutlined" className="ksf-button-spinner"/>}
  </span> : null;
  return <button {...props}
    onPointerEnter={tactile?event=>{props.onPointerEnter?.(event);contact(event);}:props.onPointerEnter}
    onPointerUp={event=>{contact(event);props.onPointerUp?.(event);}}
    onPointerMove={tactile?event=>{props.onPointerMove?.(event);contact(event);}:props.onPointerMove}
    onPointerDown={tactile?event=>{props.onPointerDown?.(event);contact(event);}:props.onPointerDown}
    onPointerLeave={event=>{contact(event);props.onPointerLeave?.(event);}}
    onPointerCancel={event=>{contact(event);props.onPointerCancel?.(event);}}
    data-indicator={indicator} data-matrix={matrix} data-contact={tactile||undefined} ref={nativeRef} type={type} disabled={disabled || loading} aria-busy={loading ? true : props['aria-busy']} aria-label={props['aria-label']??(spaced?children as string:undefined)}
    className={`ksf-button ${className}`.trim()} data-ksf-button-variant={variant} data-tone={tone} data-size={size} data-shape={shape}
    data-animated={activity.active} data-ghost={ghost || undefined} data-full-width={fullWidth || undefined} data-loading={loading || undefined}
    onClick={event => {
      const view = event.currentTarget.ownerDocument.defaultView;
      if (context.active && context.enabled && wave && !disabled && !loading && variant !== 'text' && props['aria-disabled'] !== true && props['aria-disabled'] !== 'true' && !view?.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        if (event.detail && view) {
          const rect = event.currentTarget.getBoundingClientRect();
          const x = (event.clientX - rect.left) / (rect.width || 1);
          const y = (event.clientY - rect.top) / (rect.height || 1);
          event.currentTarget.style.setProperty('--press-x', x * 100 + '%');
          event.currentTarget.style.setProperty('--press-y', y * 100 + '%');
        } else {
          event.currentTarget.style.removeProperty('--press-x');
          event.currentTarget.style.removeProperty('--press-y');
        }
        waveWindow.current = view; setWaveKey(++sequence.current);
      }
      onClick?.(event);
    }}
    style={{'--ksf-button-accent': `var(--ksf-color-${colors.accent})`, '--ksf-button-surface': `var(--ksf-color-${colors.surface})`, '--ksf-button-on-accent': `var(--ksf-color-${colors.onAccent})`, ...style} as CSSProperties}>
    {indicator&&<span className="ksf-key-index" aria-hidden="true"/>}{iconPosition === 'start' && adornment}{loading && !icon ? <span className="ksf-button-reserve">{content}</span> : content}{iconPosition === 'end' && adornment}
    {loading && !icon && <ControlIcon name="LoadingOutlined" className="ksf-button-spinner" aria-hidden="true"/>}
    {waveKey > 0 && <span key={waveKey} aria-hidden="true" className="ksf-button-wave" onAnimationEnd={event => {event.stopPropagation(); if(event.animationName.endsWith('ksf-button-wave-fade'))setWaveKey(current => current === waveKey ? 0 : current);}}/>}
  </button>;
});

// Submit buttons follow the form's confirmed result. The standalone example keeps its timed preview.
type SavePhase = 'idle' | 'saving' | 'success';
type OpticalAction = {type?: 'button'} | {type: 'submit'; value: SavePhase};
export const Button = withRefraction<typeof StandardButton, SavePhase, OpticalAction>(StandardButton, {
  width:236, height:32.0, mount:mountButton,
  markup:`<footer><div class="save" data-type="Button"><button class="key" id="save" aria-label="保存设置"><canvas width="116" height="116" aria-hidden="true"></canvas><span>保存设置</span><i></i></button></div></footer><span class="sr" role="status"></span>`,
});
