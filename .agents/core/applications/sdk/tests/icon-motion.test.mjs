import test from 'node:test';
import assert from 'node:assert/strict';
import {encodePackage,checksum} from '../server/protocol.js';
import {validateBuiltPackage} from '../server/pack.mjs';
import {checkIconMotion,validIconMotion} from '../src/shared/icon-motion.js';

const line={d:'M 2 2 L 75 90 L 130 12',stroke:'#33ccff',width:5,frames:[{draw:0},{draw:1}]};
const motion={version:1,duration:480,paths:[line]};
const pkg=iconMotion=>{
  const js=Buffer.from('export function mount(){}');
  return encodePackage({id:'com.example.notes',schemaVersion:1,name:'笔记',description:'',version:'1.0.0',permissions:[],sdkVersion:1,minCoreVersion:'0.6.0',
    dataStores:[],window:{entry:'frontend/index.js'},iconMotion},
    {'frontend/index.js':{content:js.toString('base64'),mode:0o644,sha256:checksum(js)}});
};
test('portable package preserves custom motion, static applications and opt-out',async()=>{
  for(const value of [undefined,false,motion]){
    checkIconMotion(value);
    assert.deepEqual((await validateBuiltPackage(pkg(value))).manifest.iconMotion,value);
  }
});
test('motion is bounded data with no external drawing, script, style, or arbitrary attributes',async()=>{
  const malformed=[null,{},true,{...motion,duration:2000},{...motion,body:{frames:[{},{x:Infinity}]}},
    {...motion,piece:{frames:[{},{}],polygon:[[2,3],[4,5],[200,1]]}},
    {...motion,paths:Array(9).fill(line)},{...motion,paths:[{...line,frames:[null,{}]}]},
    ...[{d:'M 3 5 L'},{d:'M 0 0 Q 4 5 6'},{fill:'url(https://invalid.example)'},{onload:'invalid'},
      {frames:[{},{scale:100}]},{frames:[{},{draw:2}]},{frames:[{},{filter:'none'}]}].map(p=>({...motion,paths:[{...line,...p}]}))];
  for(const value of malformed)assert.equal(validIconMotion(value),false,JSON.stringify(value));
  await assert.rejects(validateBuiltPackage(pkg(malformed.at(-1))),{code:'APP_ICON_MOTION_INVALID'});
});
test('short travelling highlights are bounded and restricted to outlined paths',()=>{
  const withTrail=opts=>validIconMotion({...motion,paths:[{...line,trail:.22,...opts}]});
  assert.equal(withTrail({}),true);
  for(const invalid of [{trail:0},{trail:1.1},{trail:'60%'},{fill:'#abcdef'}])assert.equal(withTrail(invalid),false);
});
