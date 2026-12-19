import {test} from 'node:test';
import assert from 'node:assert/strict';
import {alternatives,changeRecipe,compose,dimensions,groups,modules,newDraft,palettes,rollDimension,sections,shuffle,
  submission,toggleChoice,toggleLock,wallpaperPromptLimit,type Recipe} from '../src/components/wallpaper-composer.ts';

const empty:Recipe={choices:[],excluded:[],want:'',avoid:'',sections};
const first=()=>0;
const last=()=>0.99999;

test('the studio exposes all 1080 distinct cues, including 36 palettes, to manual and random selection',()=>{
  assert.equal(groups.length,3);
  assert.equal(dimensions.length,30);
  assert.equal(Object.keys(palettes).length,36);
  const all=new Set<string>();
  for(let i=0;i<10;i++)for(let j=0;j<36;j++){
    const pair=[(i+.5)/10,(j+.5)/36];
    const values=[...pair,...pair,0,...pair];
    const drawn=shuffle(empty,()=>values.shift()!);
    assert.equal(drawn.choices.length,3);
    for(const [k,choice] of drawn.choices.entries()){
      const dim=groups[k].dimensions[i];
      assert.equal(dim.options.length,36);
      assert.equal(choice.label,dim.label);
      assert.equal(choice.value,dim.options[j]);
      assert.ok(!choice.locked);
      assert.ok(toggleChoice(empty,dim.label,choice.value).choices[0].locked);
      all.add(choice.value);
    }
    assert.equal(compose(drawn).split('【本次创意引导】').length,2);
    const next=shuffle(drawn,last);
    assert.equal(next.choices.length,2);
    for(const item of drawn.choices)assert.ok(!next.choices.some(c=>c.label===item.label));
  }
  assert.equal(all.size,1080);
});

test('explicit choices replace the same dimension, deselect on repeat and never coexist with an exclusion',()=>{
  const {label,options:[a,b]}=dimensions[0];
  const chosen=toggleChoice(toggleChoice(empty,label,a),label,b);
  assert.deepEqual(chosen.choices,[{label,value:b,locked:true}]);
  assert.deepEqual(toggleChoice(chosen,label,b),empty);
  const blocked=toggleChoice(chosen,label,b,true);
  assert.deepEqual(blocked.choices,[]);
  assert.deepEqual(blocked.excluded,[b]);
  assert.deepEqual(toggleChoice(blocked,label,b,true),empty);
  assert.deepEqual(toggleChoice(blocked,label,b),chosen);
});

test('shuffle respects multiple pins, exclusions, custom text and disabled sections',()=>{
  const [a,b]=dimensions;
  const custom={...empty,want:'低视角',avoid:'大块阴影',sections:sections.slice(1)};
  const pins=toggleChoice(toggleChoice(custom,b.label,b.options[0]),a.label,a.options[0]);
  const sample=shuffle(pins,first);
  assert.deepEqual(sample.choices.slice(0,2),pins.choices);
  const rolled=shuffle(toggleLock({...sample,excluded:[a.options[1]]},a.label),first);
  assert.equal(rolled.choices[0].value,a.options[2]);
  assert.equal(rolled.choices[1].value,b.options[0]);
  assert.equal(rolled.want,custom.want);
  assert.equal(rolled.avoid,custom.avoid);
  assert.deepEqual(rolled.sections,custom.sections);
  assert.deepEqual(rolled.excluded,[a.options[1]]);
  const reroll=rollDimension(sample,b,last);
  assert.equal(reroll.choices[1].value,b.options.at(-1));
  assert.equal(reroll.choices[1].locked,true);
  assert.deepEqual(reroll.choices.slice(2),sample.choices.slice(2));
});

test('an exhausted dimension or category cannot reintroduce excluded items',()=>{
  const dim=dimensions[0];
  const blocked={...empty,excluded:groups[0].dimensions.flatMap(d=>d.options)};
  assert.deepEqual(alternatives(blocked,dim),[]);
  assert.equal(rollDimension(blocked,dim),blocked);
  assert.ok(shuffle(blocked,first).choices.every(c=>!blocked.excluded.includes(c.value)));
  assert.ok(shuffle({...empty,excluded:[dim.options[0]]},first).choices[0].value===dim.options[1]);
  assert.ok(shuffle({...empty,excluded:dimensions.flatMap(d=>d.options)},last).choices.length===0);
});

test('the prompt contains only active blocks, positive and negative requests and no hidden style',()=>{
  const plain=compose(empty);
  assert.match(plain,/16:9.*2560 × 1440/);
  assert.doesNotMatch(plain,/蓝|白瓷|瓷白|织物|针线|纤维|书布|纸张|40%|鹤|刺绣|本次创意引导/);
  for(const section of sections){
    assert.ok(plain.includes(modules[section]));
    assert.ok(!compose({...empty,sections:sections.filter(s=>s!==section)}).includes(modules[section]));
  }
  const custom=compose({...empty,sections:[],want:'  夜市\n刚收摊 ',avoid:'刺绣',excluded:['晨光']});
  assert.match(custom,/【我想要】\n夜市\n刚收摊/);
  assert.match(custom,/【请避免出现】\n晨光\n刺绣/);
  assert.doesNotMatch(custom,/16:9/);
  assert.equal(wallpaperPromptLimit,65536);
});

test('manual editing submits verbatim and never silently falls back on an empty manual draft',()=>{
  const draft=newDraft();
  const manual='  一幅山景。\n原样保留  ';
  assert.equal(submission({...draft,useManual:true}),compose(draft.recipe));
  assert.equal(submission({...draft,manual}),compose(draft.recipe));
  assert.equal(submission({...draft,useManual:true,manual}),manual);
  assert.equal(submission({...draft,useManual:true,manual:''}),'');
});

test('live preview follows the recipe while preserving a manual version for reuse',()=>{
  const draft={...newDraft(),manual:'单独编辑的文本',useManual:true};
  const lock=changeRecipe(draft,toggleLock(draft.recipe,draft.recipe.choices[0].label));
  assert.equal(submission(lock),draft.manual);
  const changed=changeRecipe(lock,{...lock.recipe,want:'落日'});
  assert.equal(submission(changed),compose(changed.recipe));
  assert.match(submission(changed),/落日/);
  assert.equal(submission({...changed,useManual:true}),draft.manual);
});
