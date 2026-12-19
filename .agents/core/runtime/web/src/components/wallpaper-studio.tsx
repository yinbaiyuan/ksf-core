import {useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {Check,CircleMinus,Copy,Dices,History,Lock,LockOpen,Redo2,RotateCcw,
  Shuffle,Sparkles,Undo2,X} from 'lucide-react';
import {Button} from '@ksf/sdk/button';
import {Dialog} from '@ksf/sdk/dialog';
import {wallpapers} from './wallpaper-catalog';
import {category,categoryIcons,Library} from './wallpaper-library';
import {
  alternatives,changeRecipe,compose,dimensions,modules,rollDimension,sections,shuffle,submission,
  toggleLock,wallpaperPromptLimit,groups,type Draft,type Recipe,
} from './wallpaper-composer';
import './wallpaper-studio.css';

type Props={
  initial:Draft; previous?:Draft; disabled:boolean;
  onClose:(draft:Draft,instruction?:string)=>void;
};

function Action({label,children,onClick,disabled,pressed}:{
  label:string;children:ReactNode;onClick:()=>void;disabled?:boolean;pressed?:boolean;
}){
  return <button type="button" className="wp-icon" aria-label={label} title={label}
    aria-pressed={pressed} disabled={disabled} onClick={onClick}>{children}</button>;
}

function Mix({recipe,change,jump}:{
  recipe:Recipe;change:(value:Recipe,field?:string)=>void;jump:(label:string)=>void;
}){
  const {choices,excluded,want,avoid}=recipe;
  const list=useRef<HTMLDivElement>(null);
  const wantField=useRef<HTMLTextAreaElement>(null);
  const latest=choices[0]?.label;
  useLayoutEffect(()=>{if(list.current)list.current.scrollTop=0;},[latest]);
  const pinned=choices.filter(c=>c.locked).length;
  const fixed=pinned===choices.length&&groups.every((_,i)=>choices.some(c=>category(c.label)===i));
  return <section className="wp-mix" aria-label="我的组合">
    <div className="wp-mix-heading">
      <h3>我的组合</h3>
      {choices.length>0&&<button className="wp-link" type="button" title="保留排除项和输入内容" onClick={()=>change({...recipe,choices:[]})}>清空已选</button>}
      <button type="button" className="wp-link wp-write" onClick={()=>{
        wantField.current?.focus({preventScroll:true});
        wantField.current?.scrollIntoView({block:'center'});
      }}>写要求</button>
      <Button className="wp-shuffle" variant="outlined" tone="primary" disabled={fixed} title="保留锁定项，重新抽取其他灵感"
        onClick={()=>{change(shuffle(recipe));if(list.current)list.current.scrollTop=0;}}>
        <Shuffle size={15}/>再次随机
      </Button>
    </div>
    <div className="wp-picked" ref={list} aria-live="polite">
      {!choices.length&&<p className="wp-empty">点选灵感，或直接写下你的想法。</p>}
      {choices.map(({label,value,locked})=>{
        const group=category(label);
        const Icon=categoryIcons[group];
        const dim=dimensions.find(d=>d.label===label)!;
        return <div className="wp-choice" key={label}>
          <button className="wp-jump" type="button" onClick={()=>jump(label)} title={'查看'+label+'的其他选项'}>
            <Icon size={16} data-group={group}/><span>{label}</span><strong key={value}>{value}</strong>
          </button>
          <Action label={(locked?'解锁':'锁定')+value} pressed={locked} onClick={()=>change(toggleLock(recipe,label))}>
            {locked?<Lock size={15}/>:<LockOpen size={15}/>}
          </Action>
          <Action label={'换一个'+label} disabled={!alternatives(recipe,dim).length} onClick={()=>change(rollDimension(recipe,dim))}><Dices size={17}/></Action>
          <Action label={'移除'+value} onClick={()=>change({...recipe,choices:choices.filter(c=>c.label!==label)})}><X size={16}/></Action>
        </div>;
      })}
    </div>
    <div className="wp-hint">{fixed?'三类灵感均已锁定，解锁后可再次随机。':pinned?'已锁定 '+pinned+' 项，随机时保留。':'手选会自动锁定，同一维度可选一项。'}</div>
    <label className="wp-field">我想要
      <textarea ref={wantField} rows={2} value={want} maxLength={wallpaperPromptLimit} placeholder="写下一个画面、一段故事，或任何你想保留的细节…"
        onChange={e=>change({...recipe,want:e.target.value},'want')}/>
    </label>
    <label className="wp-field">我想避开
      <textarea rows={2} value={avoid} maxLength={wallpaperPromptLimit} placeholder="不希望出现的内容、颜色或风格…"
        onChange={e=>change({...recipe,avoid:e.target.value},'avoid')}/>
    </label>
    {!!excluded.length&&<div className="wp-exclusions" aria-label="已排除" role="group" aria-live="polite">
      {excluded.map(value=><button type="button" key={value} aria-label={'取消排除'+value}
        onClick={()=>change({...recipe,excluded:excluded.filter(v=>v!==value)})}><CircleMinus size={13}/>{value}<X size={13}/></button>)}
    </div>}
    <div className="wp-blocks">
      <h4>提示词模块<button type="button" className="wp-link" onClick={()=>change({...recipe,sections:recipe.sections.length?[]:sections})}>
        {recipe.sections.length?'全部关闭':'全部开启'}</button></h4>
      <div role="group" aria-label="提示词模块">{sections.map(key=>{
        const enabled=recipe.sections.includes(key);
        return <button type="button" key={key} title={modules[key]} aria-pressed={enabled}
          onClick={()=>change({...recipe,sections:enabled?recipe.sections.filter(k=>k!==key):[...recipe.sections,key]})}>
          <span>{enabled&&<Check size={12} strokeWidth={3}/>}</span>{key}
        </button>;
      })}</div>
    </div>
  </section>;
}

function FullText({draft,text,update}:{
  draft:Draft;text:string;update:(draft:Draft,field?:string)=>void;
}){
  const editor=useRef<HTMLTextAreaElement>(null);
  const {manual,useManual,recipe}=draft;
  useLayoutEffect(()=>{
    if(editor.current&&editor.current!==document.activeElement)editor.current.scrollTop=0;
  },[recipe.choices,recipe.excluded,recipe.want,recipe.avoid,useManual]);
  const [feedback,setFeedback]=useState<{text:string;label:string}>();
  return <section className="wp-full">
    <div className="wp-text-tools">
      <h3>提示词全文</h3>
      <small>{text.length.toLocaleString()} 字符</small>
      {manual!==undefined&&<button type="button" className="wp-link"
        onClick={()=>update({...draft,useManual:!useManual})}>
        {useManual?'用组合稿':'用手写稿'}
      </button>}
      <button type="button" className="wp-link" onClick={async()=>{
        try{await navigator.clipboard.writeText(text);setFeedback({text,label:'已复制'});}
        catch{setFeedback({text,label:'请手动复制'});}
      }}><Copy size={14}/>{feedback?.text===text?feedback.label:'复制'}</button>
    </div>
    <textarea ref={editor} aria-label="提示词全文" value={text} spellCheck={false}
      placeholder="写下你的完整提示词…" onChange={e=>{
        setFeedback(undefined);
        const value=e.target.value;
        const edited=value!==compose(recipe);
        update({...draft,manual:edited?value:undefined,useManual:edited},'manual');
      }}/>
    <p role="status">{useManual?'将使用手写稿。调整组合后，手写稿会保留。':
      manual!==undefined?'将使用当前组合。可随时取回手写稿。':'随组合实时更新，可直接编辑。'}</p>
  </section>;
}

export function WallpaperStudio({initial,previous,disabled,onClose}:Props){
  const [draft,setDraft]=useState(initial);
  const {recipe,useManual}=draft;
  const [active,setActive]=useState(recipe.choices[0]?.label??dimensions[0].label);
  const [browseKey,setBrowseKey]=useState(0);
  const undo=useRef<Draft[]>([]);
  const redo=useRef<Draft[]>([]);
  const typing=useRef<string|undefined>(undefined);
  const library=useRef<HTMLDivElement>(null);
  const instruction=submission(draft);
  const error=disabled?'当前有背景任务正在处理，请稍后再试。':!instruction.trim()?'请先填写提示词。':instruction.length>wallpaperPromptLimit?'提示词超过 65,536 字符，请缩短后再生成。':'';

  function update(next:Draft,field?:string){
    if(!field||typing.current!==field)undo.current=[...undo.current.slice(-29),draft];
    typing.current=field;
    redo.current=[];
    setDraft(next);
  }
  function travel(back:boolean){
    const from=back?undo.current:redo.current;
    const to=back?redo.current:undo.current;
    const target=from.pop();
    if(target){to.push(draft);typing.current=undefined;setDraft(target);}
  }
  function load(source:Draft){
    setActive(source.recipe.choices[0]?.label??dimensions[0].label);
    setBrowseKey(k=>k+1);
    update(source);
  }
  function change(next:Recipe,field?:string){
    update(changeRecipe(draft,next),field);
  }
  return <Dialog open centered width={1520} className="wp-studio" closeOnOutside={false}
    title={<span className="wp-title">
      <span className="wp-art" aria-hidden="true">{['coral','ascent','ridge'].map(id=>
        <img key={id} src={wallpapers.find(w=>w.id===id)?.thumbnail} alt=""/>)}</span>
      AI 壁纸创作
    </span>}
    onClose={()=>onClose(draft)}
    footer={<>
      <div className="wp-caption" aria-live="polite">{error?<span role="alert">{error}</span>:
        <>{useManual?'将使用手写稿。':''}确认后使用 AI 额度，生成后自动应用并加入图库。</>}</div>
      <Button onClick={()=>onClose(draft)}>取消</Button>
      <Button variant="solid" tone="primary" disabled={disabled||!!error}
        onClick={()=>onClose(draft,instruction)}><Sparkles size={16}/>确定生成</Button>
    </>}>
    <div className="wp-toolbar">
      <div className="wp-history">
        {previous&&<Action label="恢复上次方案" onClick={()=>load(previous)}><History size={17}/></Action>}
        <Action label="撤销" disabled={!undo.current.length} onClick={()=>travel(true)}><Undo2 size={17}/></Action>
        <Action label="重做" disabled={!redo.current.length} onClick={()=>travel(false)}><Redo2 size={17}/></Action>
        <Action label="恢复默认" disabled={draft===initial} onClick={()=>load(initial)}><RotateCcw size={16}/></Action>
      </div>
    </div>
    <div className="wp-workspace">
      <div ref={library} className="wp-layout">
        <Library key={browseKey} active={active} select={setActive} recipe={recipe} change={change}/>
        <Mix recipe={recipe} change={change} jump={label=>{setActive(label);setBrowseKey(k=>k+1);library.current?.scrollTo(0,0);}}/>
      </div>
      <FullText draft={draft} text={instruction} update={update}/>
    </div>
  </Dialog>;
}
