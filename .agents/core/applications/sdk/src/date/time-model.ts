export function timeSeconds(value:string){const match=/^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);if(!match)return null;const h=Number(match[1]),m=Number(match[2]),s=Number(match[3]??0);return h<24&&m<60&&s<60?h*3600+m*60+s:null;}
export function timeText(time:number,seconds:boolean){const h=Math.floor(time/3600),m=Math.floor(time/60)%60,s=time%60;return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}${seconds?':'+String(s).padStart(2,'0'):''}`;}
export function isTimeAllowed(time:number|null,{min=null,max=null,step=0}:{min?:number|null;max?:number|null;step?:number}={}){if(time===null||!Number.isInteger(time)||time<0||time>=86400)return false;const inRange=min===null||max===null||min<=max?(min===null||time>=min)&&(max===null||time<=max):time>=min||time<=max;if(!inRange)return false;return !(step>0)||Math.abs((time-(min??0))/step-Math.round((time-(min??0))/step))<1e-7;}
export function timeChoices(seconds:boolean,{min=null,max=null,step=0}:{min?:number|null;max?:number|null;step?:number}={}){const values:number[]=[],hours=new Map<number,number[]>(),minutes=new Map<number,number[]>(),set=new Set<number>(),unitSets=[new Set<number>(),new Set<number>(),new Set<number>()];for(let at=0;at<86400;at+=seconds?1:60){if(step>0&&Math.abs((at-(min??0))/step-Math.round((at-(min??0))/step))>=1e-7)continue;const h=Math.floor(at/3600),m=Math.floor(at/60)%60,s=at%60;unitSets[0].add(h);unitSets[1].add(m);unitSets[2].add(s);if(!isTimeAllowed(at,{min,max,step}))continue;values.push(at);set.add(at);const hs=hours.get(h)??[],ms=minutes.get(h*60+m)??[];hs.push(at);ms.push(at);hours.set(h,hs);minutes.set(h*60+m,ms);}return {values,hours,minutes,set,unitOptions:unitSets.map(unit=>[...unit].sort((a,b)=>a-b))};}

/** The existing minute buckets already exclude invalid values. Move one valid
 * bucket per detent, preserving seconds whenever possible. Never wrap the day. */
export function dragMinutes(start:number,delta:number,minutes:Map<number,number[]>) {
 const origin=Math.floor(start/60);
 let key=origin,remaining=Math.abs(Math.trunc(delta)),next=start;
 while(remaining>0){
  key+=Math.sign(delta);
  if(key<0||key>=1440)break;
  const allowed=minutes.get(key);
  if(!allowed?.length)continue;
  const sameSecond=key*60+start%60;
  next=allowed.includes(sameSecond)?sameSecond:allowed[0];
  remaining--;
 }
 return next;
}
