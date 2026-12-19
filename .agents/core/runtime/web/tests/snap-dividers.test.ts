import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cellBounds,snapLayouts} from '../src/desktop/snap-layout.ts';
import {gridDividers,moveDivider,reflowTiles} from '../src/desktop/snap-dividers.ts';
import {frameBounds} from '../src/desktop/workspace-model.ts';
import {inflate,rect} from '../src/desktop/work-records.ts';

const area={width:1441,height:803};
function windows(name:string){
  const layout=snapLayouts.find(l=>l.id===name)!;
  return layout.slots.map((_,index)=>{
    const bounds=cellBounds({layout,index},area);
    return {id:String(index),groupId:'work',z:10-index,mode:'normal' as const,bounds,normal:bounds};
  });
}

test('each of the eight layouts exposes just its shared edges, including the two T layouts',()=>{
  for(const [id,axes] of Object.entries({halves:'x','wide-left':'x','wide-right':'x',thirds:'xx',
    'stack-right':'xy','stack-left':'xy',quarters:'xy',rows:'y'})){
    const stack=windows(id),lines=gridDividers(stack,area);
    assert.equal(lines.map(d=>d.axis).join(''),axes,id);
    for(const d of lines){
      const {changes}=moveDivider(d,d.edge+42);
      const adjusted=stack.map(w=>({...w,bounds:changes.get(w.id)??w.bounds}));
      const after=gridDividers(adjusted,area);
      assert.equal(after.length,lines.length,id);
      assert(after.some(line=>line.axis===d.axis&&line.edge===d.edge+42&&line.gap===6),id);
      const pixels=adjusted.reduce((sum,{bounds:b})=>sum+(b.width+6)*(b.height+6),0);
      assert.equal(pixels,(area.width+6)*(area.height+6),id);
      for(const w of adjusted){
        assert.deepEqual(frameBounds(w,area,.5,{width:980,height:720}),w.bounds,id);
      }
    }
  }
});

test('a shared full-height edge resizes both rows and the short edge only its own stack',()=>{
  for(const name of ['stack-left','stack-right','quarters']){
    const [vertical,horizontal]=gridDividers(windows(name),area);
    const count=name==='quarters'?4:3;
    const {changes}=moveDivider(vertical,900);
    assert.equal(changes.size,count);
    for(const {id} of vertical.before)assert.equal(changes.get(id)?.width,900);
    for(const {id} of vertical.after)assert.equal(changes.get(id)?.x,906);
    assert.equal(moveDivider(horizontal,311).changes.size,count===4?4:2);
  }
});

test('the other third stays fixed and extreme drags preserve minimum sizes',()=>{
  const [left,right]=gridDividers(windows('thirds'),area);
  const narrow=moveDivider(left,9999).changes;
  assert.equal(narrow.has('2'),false);
  assert.equal(narrow.get('1')?.width,320);
  assert.equal(moveDivider(right,-9999).changes.get('1')?.width,320);
  const [line]=gridDividers(windows('rows'),area);
  assert.equal(moveDivider(line,-50).changes.get('0')?.height,240);
  assert.equal(moveDivider(line,900).changes.get('1')?.height,240);
  assert.equal(moveDivider(line,line.reset).edge,line.edge);
});

test('custom splits survive browser storage and resize without linking unrelated desktops',()=>{
  for(const id of ['quarters','thirds','stack-left','rows']){
    let stack=windows(id);
    for(let n=0;n<gridDividers(stack,area).length;n++){
      const d=gridDividers(stack,area)[n];
      const {changes}=moveDivider(d,d.edge+53);
      stack=stack.map(w=>{
        const bounds=inflate(rect(changes.get(w.id)??w.bounds,area),area);
        return {...w,bounds,normal:bounds};
      });
    }
    const smaller={width:1190,height:705};
    const scaled=reflowTiles(stack,area,smaller);
    const lines=gridDividers(stack.map(w=>({...w,bounds:scaled.get(w.id)!})),smaller);
    assert.equal(lines.length,gridDividers(windows(id),area).length);
    assert(lines.every(d=>d.gap===6));
    assert.notEqual(lines[0].edge,gridDividers(windows(id),area)[0].edge);
  }
  const [a,b]=windows('halves');
  const left={x:0,y:0,width:570,height:803},right={x:582,y:0,width:859,height:803};
  assert.equal(reflowTiles([{...a,normal:left},{...b,normal:right,groupId:'elsewhere'}],area,{width:1150,height:700}).size,0);
});

test('a single window, an unrelated floating frame and a covered layout have no handles',()=>{
  const [a,b]=windows('halves');
  assert.equal(gridDividers([a],area).length,0);
  assert.equal(gridDividers([a,{...b,bounds:{...b.bounds,x:b.bounds.x-40}}],area).length,0);
  assert.equal(gridDividers([{...a,mode:'max'},a,b],area).length,0);
  assert.equal(gridDividers([{...a,mode:'left'},{...b,mode:'right'}],area).length,0);
  const [d]=gridDividers([a,b,{...a,z:1,id:'covered'}],area);
  assert.deepEqual(d.before.map(w=>w.id),[a.id]);
});
