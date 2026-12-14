import {withRefraction} from './refraction/control';
import {attachDial as mountDial} from './refraction/drivers.js';
import {Graduations,Reading} from './primitives/instrument';
import './controls/dial.css';
import {forwardRef,type HTMLAttributes} from 'react';
import Source from './fidelity/kokonut/detent-dial';
import {FidelityScope} from './fidelity/scope';
import {useElementRef,useValue,useFormReset} from './primitives/state';
export interface DialProps extends Omit<HTMLAttributes<HTMLDivElement>,'defaultValue'|'onChange'> {label:string;value?:number;defaultValue?:number;onValueChange?:(value:number)=>void;min?:number;max?:number;step?:number;unit?:string;size?:number;disabled?:boolean;name?:string;formatValue?:(value:number)=>string}
const StandardDial=forwardRef<HTMLDivElement,DialProps>(function Dial({label,value,defaultValue=21,onValueChange,min=16,max=30,step=.5,unit='°',size=240,disabled=false,name,formatValue,...props},ref){
 const [node,assign]=useElementRef(ref),[current,setCurrent,reset]=useValue(value,defaultValue,onValueChange);useFormReset(node,value===undefined,reset);
 const low=Number.isFinite(min)?min:16,high=Number.isFinite(max)?Math.max(low+.001,max):Math.max(low+14,30),increment=Number.isFinite(step)&&step>0?step:.5;const safe=Math.max(low,Math.min(high,Number.isFinite(current)?current:low));
 return <div {...props} className={('ksf-dial '+(props.className??'')).trim()} style={{display:'inline-flex',maxWidth:'100%',minWidth:0,...props.style}}><FidelityScope module="detent-dial" inline paused={disabled}><Source controlRef={assign} label={label} value={safe} onValueChange={setCurrent} defaultValue={defaultValue} min={low} max={high} step={increment} formatValue={formatValue??(v=>`${v.toFixed(Math.min(5,String(increment).split('.')[1]?.length??0))}${unit}`)} size={Math.max(80,Math.min(480,Number.isFinite(size)?size:240))} disabled={disabled}/></FidelityScope>{size<=112&&<span className="ksf-dial-meter" aria-hidden="true"><span><Reading text={formatValue?formatValue(safe):String(safe)}/>{!formatValue&&<span>{unit}</span>}</span><Graduations count={22} fraction={(safe-low)/(high-low)}/></span>}{name&&<input type="hidden" name={name} value={safe} disabled={disabled}/>}</div>;
});

export const Dial = withRefraction<typeof StandardDial, number>(StandardDial, {
  width:251, height:77.0, mount:mountDial,
  markup:`<section id="adjust"><div class="sample" data-type="Dial"><h2 class="rf-heading" id="dialTitle">旋钮调节</h2><div class="dialUnit"><div class="dial" id="dial" role="slider" aria-labelledby="dialTitle" tabindex="0" aria-valuemin="0" aria-valuemax="100" aria-valuenow="62"><svg class="graduations" viewBox="0 0 100 100" aria-hidden="true"></svg><div class="knob glass"><span></span><i></i></div></div><div class="dialText"><strong><span id="volume">62</span><small>%</small></strong><div id="bars" aria-hidden="true"></div></div></div></div></section><span class="sr" role="status"></span>`,
});
