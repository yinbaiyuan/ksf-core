import {useLayoutEffect, useRef, useState} from 'react';
import {
  Aperture, Armchair, BookOpen, Boxes, Camera, Check, CircleMinus, Clapperboard,
  Clock3, Coffee, Compass, Dices, Drama, Eye, Fingerprint, Frame,
  Handshake, Heart, Landmark, Layers, Leaf, Lightbulb, MapPin, Mountain,
  Orbit, Palette, PenTool, Puzzle, Search, Shapes, Sparkles, Sun, Telescope, Users,
  Waves, Wind, X, type LucideIcon,
} from 'lucide-react';
import {alternatives, dimensions, groups, palettes, rollDimension, toggleChoice, type Dimension, type Recipe} from './wallpaper-composer';

export const categoryIcons=[Compass,Palette,Sparkles];
const icons:Record<string,LucideIcon>={
  探索领域:Telescope, 日常切片:Coffee, 空间舞台:MapPin, 物件原型:Armchair, 自然现象:Waves,
  文化灵感:Drama, 人间群像:Users, 历史现场:Landmark, 大地景观:Mountain, 生命观察:Leaf,
  创作媒介:PenTool, 色彩关系:Palette, 观看视角:Eye, 光线设计:Sun, 画面组织:Layers,
  质感实验:Boxes, 摄影语言:Camera, 镜头效果:Aperture, 艺术流派:Frame, 造型语言:Shapes,
  世界规则:Orbit, 情绪底色:Heart, 故事瞬间:Clapperboard, 运动方式:Wind, 时间尺度:Clock3,
  创意手法:Lightbulb, 哲学命题:BookOpen, 人际关系:Handshake, 感官联想:Fingerprint, 叙事线索:Puzzle,
};

export function category(label:string){
  return groups.findIndex(g=>g.dimensions.some(d=>d.label===label));
}

export function Library({recipe,change,active,select}:{
  recipe:Recipe;change:(recipe:Recipe)=>void;active:string;select:(label:string)=>void;
}){
  const [exclude,setExclude]=useState(false);
  const [query,setQuery]=useState('');
  const search=useRef<HTMLInputElement>(null);
  const remembered=useRef<Record<number,string>>({});
  const index=category(active);
  const group=groups[index];
  const current=group.dimensions.find(d=>d.label===active)!;
  const term=query.trim();
  const results=term?dimensions.map(d=>({...d,options:d.label.includes(term)?d.options:d.options.filter(v=>v.includes(term))}))
    .filter(d=>d.options.length):[current];
  const nav=useRef<HTMLElement>(null);
  const resultsRef=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const current=nav.current?.querySelector('button[aria-pressed=true]');
    if(current)current.scrollIntoView({block:'nearest'});
    const picked=resultsRef.current?.querySelector('[data-picked]');
    if(!term&&picked)picked.scrollIntoView({block:'nearest'});
  },[term,active]);
  const selected=recipe.choices.map(c=>c.value);
  const choose=(label:string)=>{
    remembered.current[index]=active;
    setQuery('');
    select(label);
  };
  function options(dim:Dimension){
    return <div className="wp-options" data-wide={dim.options.some(s=>s.length>8)||undefined} role="group" aria-label={dim.label} data-colors={dim.label==='色彩关系'||undefined}>
      {dim.options.map(value=>{
        const picked=selected.includes(value);
        const banned=recipe.excluded.includes(value);
        return <button key={value} type="button" className="wp-option" data-picked={picked||undefined} data-banned={banned||undefined}
          aria-pressed={exclude?banned:picked} aria-label={(exclude?'排除':'选用')+value}
          onClick={()=>change(toggleChoice(recipe,dim.label,value,exclude))}>
          {palettes[value]&&<span className="wp-palette" aria-hidden="true">
            {palettes[value].split(' ').map(color=><i key={color} style={{backgroundColor:color}}/>)}
          </span>}
          {value}
          {picked?<Check size={14}/>:banned?<CircleMinus size={14}/>:null}
        </button>;
      })}
    </div>;
  }
  return <section className="wp-library" aria-label="创意库">
    <div className="wp-categories">
      {groups.map((g,i)=>{
        const Icon=categoryIcons[i];
        return <button type="button" key={g.name} aria-pressed={!term&&i===index}
          onClick={()=>choose(i===index?active:remembered.current[i]??g.dimensions[0].label)}>
          <Icon size={17}/>{g.name}
        </button>;
      })}
      <div className="wp-search">
        <Search size={15}/>
        <input aria-label="搜索所有维度和选项" ref={search} placeholder="搜索全部灵感" value={query}
          onChange={e=>setQuery(e.target.value)}/>
        {query&&<button aria-label="清空搜索" type="button" onClick={()=>{setQuery('');search.current?.focus();}}><X size={14}/></button>}
      </div>
    </div>
    <div className="wp-catalog" data-searching={!!term||undefined}>
      {!term&&<nav ref={nav} aria-label={group.name+'维度'} key={group.name}>
        {group.dimensions.map(({label})=>{
          const Icon=icons[label]??Lightbulb;
          return <button type="button" key={label} aria-pressed={active===label} onClick={()=>choose(label)}>
            <Icon size={16}/>{label}{recipe.choices.some(c=>c.label===label)&&<Check size={14} aria-label="已选"/>}
          </button>;
        })}
      </nav>}
      <div className="wp-browser">
        <div className="wp-browser-title">
          <strong>{term?'搜索结果':active}</strong>
          {!term&&<button type="button" className="wp-icon" aria-label={'随机选择'+active} title="只随机这个维度"
            disabled={!alternatives(recipe,current).length} onClick={()=>change(rollDimension(recipe,current))}><Dices size={17}/></button>}
          <div className="wp-mode" role="group" aria-label="点击选项时">
            <button type="button" aria-pressed={!exclude} onClick={()=>setExclude(false)}><Check size={14}/>选用</button>
            <button type="button" aria-pressed={exclude} onClick={()=>setExclude(true)}><CircleMinus size={13}/>排除</button>
          </div>
        </div>
        <div ref={resultsRef} key={term||active} className="wp-results" data-exclude={exclude||undefined}>
          {results.map(dim=><div key={dim.label}>
            {term&&<h4>{groups[category(dim.label)].name} · {dim.label}</h4>}
            {options(dim)}
          </div>)}
          {!results.length&&<div className="wp-empty" role="status">没有匹配的灵感，换个词试试，或写进「我想要」。</div>}
        </div>
      </div>
    </div>
  </section>;
}
