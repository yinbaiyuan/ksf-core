import {wallpaperGroups, wallpaperSpec, wallpaperPromptLimit, wallpaperColors} from '../../../src/services/wallpaper-prompts.js';

export {wallpaperPromptLimit};
export const palettes:Record<string,string> = wallpaperColors;
export const groups = wallpaperGroups.map(({name,pool})=>({
  name, dimensions:Object.entries(pool).map(([label,values])=>({label,options:values.split(' ')})),
}));
export type Dimension = typeof groups[number]['dimensions'][number];
export const dimensions = groups.flatMap(group=>group.dimensions);
export const modules = {
  创意构思:'让灵感的碰撞决定画面的主体和表现方式。寻找意想不到却令人信服的联系，允许大胆转化，别把关键词逐个画出来。跳过最容易想到的答案，找到一个只有这幅作品才有的妙处。',
  美感与细节:'让构图、色彩、光影与质感服务于同一个想法。缩小看，轮廓和节奏依然动人。放大看，视线停留的地方经得起推敲。细节有主次，繁简取决于表达，把所选的艺术语言发挥到极致。',
  意境与情绪:'让情绪自然流露。让画面之外还有可想象的世界，让定格的瞬间拥有过去与未来。留一点未说尽的意味，给人会心一笑、唤起记忆或忽然获得灵感的机会。',
  创作自审:'动笔前推敲作品最出人意料、最美、最耐看的地方。即使没有解释，它能打动人吗？如果只能选一幅代表作参展，你会选它吗？若还不满意，继续打磨构思。只呈现最终作品。',
  桌面规格:wallpaperSpec,
};
export type Section = keyof typeof modules;
export const sections = Object.keys(modules) as Section[];
export type Choice = {label:string; value:string; locked:boolean};
export type Recipe = {
  choices:Choice[];
  excluded:string[];
  want:string;
  avoid:string;
  sections:Section[];
};
export type Draft = {recipe:Recipe; useManual:boolean; manual?:string};
type Random = ()=>number;
const pick = <T,>(list:T[], random:Random)=>list[Math.floor(random()*list.length)];

export function alternatives(recipe:Recipe,dim:Dimension) {
  const current=recipe.choices.find(c=>c.label===dim.label);
  return dim.options.filter(value=>value!==current?.value&&!recipe.excluded.includes(value));
}

// Only a library selection is an exact exclusion. Free text is sent as written.
export function toggleChoice(recipe:Recipe,label:string,value:string,exclude=false):Recipe {
  const {choices,excluded}=recipe;
  const rest=excluded.filter(item=>item!==value);
  if(exclude) return {
    ...recipe, excluded:rest.length<excluded.length?rest:[value,...excluded],
    choices:choices.filter(c=>c.value!==value),
  };
  const next={label,value,locked:true};
  const current=choices.find(c=>c.label===label);
  return {...recipe,excluded:rest,choices:current?.value===value?
    choices.filter(c=>c!==current):current?choices.map(c=>c===current?next:c):[next,...choices]};
}

export function rollDimension(recipe:Recipe,dim:Dimension,random:Random=Math.random):Recipe {
  const available=alternatives(recipe,dim);
  if(!available.length)return recipe;
  const result=toggleChoice(recipe,dim.label,pick(available,random));
  const previous=recipe.choices.find(c=>c.label===dim.label);
  return previous&&!previous.locked ? toggleLock(result,dim.label) : result;
}

export function toggleLock(recipe:Recipe,label:string):Recipe {
  return {...recipe,choices:recipe.choices.map(c=>c.label===label?{...c,locked:!c.locked}:c)};
}

// Each group with pins keeps all of them. Other groups draw a fresh dimension,
// preferring one absent from the last roll. A fully excluded group is skipped.
export function shuffle(recipe:Recipe,random:Random=Math.random):Recipe {
  const choices:Choice[]=[];
  for(const [index,group] of groups.entries()){
    const previous=recipe.choices.filter(c=>group.dimensions.some(d=>d.label===c.label));
    const pins=previous.filter(c=>c.locked);
    if(pins.length){
      for(const choice of previous){
        const dim=group.dimensions.find(d=>d.label===choice.label)!;
        const pool=alternatives(recipe,dim);
        choices.push(choice.locked||!pool.length?choice:{...choice,value:pick(pool,random)});
      }
      continue;
    }
    if(index===2&&choices.some(c=>!c.locked)&&random()>=0.5)continue;
    const candidates=group.dimensions.filter(d=>alternatives(recipe,d).length);
    const fresh=candidates.filter(d=>!previous.some(c=>c.label===d.label));
    if(!candidates.length){choices.push(...previous);continue;}
    const dim=pick(fresh.length?fresh:candidates,random);
    choices.push({label:dim.label,value:pick(alternatives(recipe,dim),random),locked:false});
  }
  return {...recipe,choices};
}

export function newDraft(last?:Recipe):Draft {
  const recipe=shuffle({choices:last?.choices.map(c=>({...c,locked:false}))??[],
    want:'',avoid:'',excluded:[],sections});
  return {recipe,useManual:false};
}

export function compose(recipe:Recipe) {
  const {choices,want,avoid,excluded}=recipe;
  const cues=choices.map(c=>c.label+'｜'+c.value).join('；');
  const negative=[excluded.join('、'),avoid.trim()].filter(Boolean).join('\n');
  return [
    cues&&'【本次创意引导】'+cues,
    '请创作一幅具有独立艺术价值、让人愿意长期收藏的原创桌面壁纸。',
    want.trim()&&'【我想要】\n'+want.trim(),
    negative&&'【请避免出现】\n'+negative,
    ...sections.filter(key=>recipe.sections.includes(key)).map(key=>'【'+key+'】\n'+modules[key]),
  ].filter(Boolean).join('\n\n');
}

export function submission({recipe,useManual,manual}:Draft){
  return useManual&&manual!==undefined?manual:compose(recipe);
}

// Changes to the composed text reactivate the live preview without discarding a
// hand-written version. A lock toggle alone should never change what is sent.
export function changeRecipe(draft:Draft,recipe:Recipe):Draft {
  return {...draft,recipe,useManual:draft.useManual&&compose(recipe)===compose(draft.recipe)};
}
