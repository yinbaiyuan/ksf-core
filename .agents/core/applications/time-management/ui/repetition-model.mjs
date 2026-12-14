import {parseRepetition} from '../domain/repetition-rule.mjs';
const units={DAILY:'天',WEEKLY:'周',MONTHLY:'个月',YEARLY:'年'};
export function repetitionModel(raw){
 if(!raw?.trim())return {rule:null,valid:true,simple:true,frequency:'WEEKLY',interval:1,summary:'不重复'};
 let rule;try{rule=JSON.parse(raw);}catch{return {rule:null,valid:false,simple:false,summary:'规则待修正'};}
 if(!rule||Array.isArray(rule)||typeof rule.ruleString!=='string'||!rule.ruleString.trim())return {rule,valid:false,simple:false,summary:'规则待修正'};
 try{parseRepetition(rule);}catch(e){return {rule,valid:false,simple:false,summary:e.code==='UNSUPPORTED_REPETITION'?'原有重复条件':'规则待修正',error:e.message};}
 const entries=rule.ruleString.replace(/^RRULE:/,'').split(';').map(s=>s.split('=')),fields=Object.fromEntries(entries),frequency=fields.FREQ,interval=Number(fields.INTERVAL||1),simple=Object.hasOwn(units,frequency)&&Number.isSafeInteger(interval)&&interval>0&&entries.every(([k])=>['FREQ','INTERVAL'].includes(k));
 return {rule,valid:true,simple,frequency,interval,summary:simple?'每'+(interval===1?'':interval)+units[frequency]+(rule.scheduleType==='FromCompletion'?' · 完成后计算':' · 固定周期'):'自定义重复'};
}
export function changeRepetition(raw,patch){const model=repetitionModel(raw);if(raw?.trim()&&(!model.valid||!model.simple))throw Error('自定义规则保留原样，请在原始规则中编辑。');const rule=model.rule||{ruleString:'FREQ=WEEKLY;INTERVAL=1',method:'Fixed',scheduleType:'Regularly',anchorDateKey:'DueDate',catchUpAutomatically:false};const frequency=patch.frequency||model.frequency,interval=patch.interval??model.interval;if(!Object.hasOwn(units,frequency)||!Number.isSafeInteger(interval)||interval<1)throw Error('重复间隔需要正整数。');const merged={...rule,...patch.rule};if(patch.rule?.anchorDateKey||patch.rule?.scheduleType)merged.method=merged.scheduleType==='FromCompletion'?(merged.anchorDateKey==='DeferDate'?'DeferUntilDate':'DueDate'):'Fixed';return JSON.stringify({...merged,ruleString:'FREQ='+frequency+';INTERVAL='+interval},null,2);}
