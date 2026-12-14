import {forwardRef,type ButtonHTMLAttributes} from 'react';
import {DaySwitch} from './controls/day-switch';
import SwitchButton from './fidelity/kokonut/switch-button';
import {FidelityScope} from './fidelity/scope';
export interface ThemeToggleProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>,'onChange'> {theme:'light'|'dark';onThemeChange:(theme:'light'|'dark')=>void;size?:'small'|'medium'|'large';showLabel?:boolean;appearance?:'compact'|'daylight'}
export const ThemeToggle=forwardRef<HTMLButtonElement,ThemeToggleProps>(function ThemeToggle({theme,onThemeChange,size='medium',showLabel=true,appearance='compact',...props},ref){if(appearance==='daylight')return <DaySwitch {...props} ref={ref} theme={theme} onThemeChange={onThemeChange} size={size}/>;return <FidelityScope theme={theme} module="switch-button" inline><span ref={node=>{if(typeof ref==='function')ref(node?.querySelector('button')??null);else if(ref)ref.current=node?.querySelector('button')??null;}} data-ksf-theme={theme}><SwitchButton {...props} theme={theme} onThemeChange={onThemeChange} size={size==='small'?'sm':size==='large'?'lg':'default'} showLabel={showLabel} reveal={false}/></span></FidelityScope>});
