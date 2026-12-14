import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateDesktop} from '../../../applications/sdk/src/shared/preferences-validation.js';
import {arrangeDesktop, cardGeometry, desktopPlacement, clockCard, desktopMetrics, isClock, splitChoices, tileBounds, toggleClock} from '../src/desktop/summit-model.ts';
import {adjustWidgetLayout, appendWidget, defaultDesktop, fitWidgetLayout, settleWidgetDrop, currentGroup, withGroupLayout, parseDesktop, type WidgetLayout} from '../src/desktop-model.ts';

const tiles = (): WidgetLayout[] => [
  {i:'attention',kind:'card',appId:'app.time',cardId:'attention',x:1,y:3,w:4,h:3,config:{selected:'inbox'}},
  {i:'stats',kind:'card',appId:'app.count',cardId:'work-stats',x:0,y:0,w:4,h:2,config:{}},
  ...Array.from({length:19},(_,i):WidgetLayout=>({kind:'app',appId:'app.shortcut'+i,i:'id'+i,x:i%9,y:9+Math.floor(i/9),w:1,h:1})),
  clockCard('clock')
];
function valid(list:WidgetLayout[], cols:number){
  for(const tile of list){
    assert(tile.x>=0 && tile.y>=0 && tile.x+tile.w<=cols);
    assert(list.every(v=>v===tile || v.x>=tile.x+tile.w || v.y>=tile.y+tile.h || v.x+v.w<=tile.x || v.y+v.h<=tile.y));
  }
}

test('summit, mirrored and mixed layouts keep the original app identities and card configuration',()=>{
  const source=tiles(),saved=structuredClone(source);
  for(const mode of ['summit','right','mixed'] as const){
    const result=arrangeDesktop(source,mode);
    valid(result,12);
    for(const n of [4,7,10])valid(fitWidgetLayout(result,n),n);
    assert.equal(result.length,source.length);
    for(const t of source){
      const next=result.find(v=>v.i===t.i)!;
      assert.equal(next.appId,t.appId);
      assert.deepEqual(next.config,t.config);
    }
    assert.deepEqual(source,saved);
    assert.equal(result.find(isClock)?.x,4);
    if(mode==='summit')assert.equal(result.find(t=>t.i==='stats')?.y,3);
  }
});

test('clock may be added over an occupied origin, moved, saved, and removed without reserving cells',()=>{
  const layout:WidgetLayout[]=[{i:'occupant',kind:'app',appId:'app.first',minW:1,minH:1,w:1,h:1,x:4,y:0}];
  const added=toggleClock(layout,'my-clock',12);
  valid(added,12);
  assert.deepEqual(added[0],layout[0]);
  const moved=settleWidgetDrop(added,fitWidgetLayout(added,12),'my-clock',{...added[1],x:1,y:4},12);
  const saved=withGroupLayout(defaultDesktop(),moved);
  const read=currentGroup(parseDesktop(saved)).layout;
  const clock=read.find(isClock)!;
  assert.equal(clock.y,4);assert.equal(clock.x,1);
  assert.deepEqual(toggleClock(read,'unused',12).map(t=>t.i),['occupant']);
});

test('desktop cells stay square and fixed across viewport sizes, including column thresholds',()=>{
  for (const icon of [48,72,96]) for (const spacing of [16,48,64]) {
    const base=desktopMetrics(1440,800,icon,spacing);
    const pitch=base.cell+base.gap;
    assert.equal(base.cell,Math.max(96,icon+24));
    for (const width of [64,320,700,8*pitch-base.gap-1,8*pitch-base.gap,1280,1920,3440]) {
      for (const height of [330,688,1080]) {
        const m=desktopMetrics(width,height,icon,spacing);
        assert.equal(m.row,base.cell);
        assert.equal(m.cell,base.cell);
        assert.equal(m.cols,Math.max(1,Math.floor((width+m.gap)/pitch)));
        assert.equal(m.width,pitch*m.cols-m.gap);
        assert.equal(m.iconSize,icon);
        assert(m.visibleRows*pitch-m.gap<=height);
        assert((m.visibleRows+1)*pitch-m.gap>height);
        assert.equal(tileBounds({x:m.cols-1,y:0,w:1,h:1},m).left,m.width-m.cell);
      }
    }
  }
});

test('narrow desktop projections keep stored positions and full-size card geometry on return',()=>{
  const saved=arrangeDesktop(tiles(),'summit');
  const original=structuredClone(saved);
  const wide=desktopMetrics(1600,720,48,48), narrow=desktopMetrics(340,600,48,48);
  const visible=fitWidgetLayout(saved,narrow.cols);
  assert(visible.every(t=>t.x+t.w<=narrow.cols));
  assert.deepEqual(saved,original);
  assert.deepEqual(fitWidgetLayout(saved,wide.cols),original);
  assert.deepEqual(tileBounds({x:0,y:0,w:4,h:3},wide),{left:0,top:0,width:420,height:312});
});

test('split uses the current two window ids in physical order, then prioritizes visible apps over pins',()=>{
  const west={id:'left-instance',appId:'app.west',minimized:false,mode:'left',z:1};
  const east={id:'right-instance',appId:'app.east',minimized:false,mode:'right',z:3};
  const available=['app.west','app.east','app.pin'];
  const both=splitChoices([east,west],['app.removed','app.pin'],available);
  assert.deepEqual(both.pair,['app.west','app.east']);
  assert.deepEqual(both.windows,[west.id,east.id]);
  assert.deepEqual(both.ids,['app.east','app.west','app.pin']);
  const single=splitChoices([{...east,minimized:true},west],[],available);
  assert.equal(single.windows,null);
  assert.deepEqual(single.ids,['app.west','app.east','app.pin']);
  assert.deepEqual(splitChoices([],['app.pin'],available).pair,['app.pin','app.west']);
});


test('card faces share a gutter without changing grid targets, icons or the clock',()=>{
 const grid=desktopMetrics(1512,900,48,48);
 const task=tiles()[0], short={...task,h:2};
 const a=cardGeometry(task,grid), b=cardGeometry(short,grid);
 assert.deepEqual(a,{insetX:10,insetY:12,width:400,height:288});
 assert.deepEqual(b,{insetX:10,insetY:8,width:400,height:188});
 assert.equal(a.insetY+grid.gap+b.insetY,32);
 assert.equal(a.insetX+grid.gap+b.insetX,32);
 assert.deepEqual(cardGeometry(clockCard('clock'),grid),{insetX:0,insetY:0,width:420,height:204});
 assert.deepEqual(cardGeometry({...task,kind:'app',w:1,h:1},grid),{insetX:0,insetY:0,width:96,height:96});
 assert.equal(cardGeometry({...task,w:1},grid).width,96);
 assert.equal(cardGeometry({...task,h:1},grid).height,96);
});

test('card outlines span their entire grid rectangle at either edge and in the middle',()=>{
 const grid={cell:104,row:111,gap:12};
 for(const x of [0,4,8]){
  for(const h of [2,3]){
   const bounds=tileBounds({x,y:1,w:4,h},grid);
   assert.deepEqual(bounds,{left:x*116,top:123,width:452,height:h===2?234:357});
  }
 }
 assert.deepEqual(tileBounds({x:2,y:0,w:3,h:1},{...grid,cell:74.5}),{left:173,top:0,width:247.5,height:111});
});

test('wide screens fill both edges, keep the preset clock central and respect custom layouts',()=>{
  const original=arrangeDesktop(tiles(),'summit');
  const saved=structuredClone(original);
  for(const [width,cols] of [[1512,13],[1680,15],[1920,17],[2560,23],[3840,35]]){
    const m=desktopMetrics(width-40,900,48,48);
    assert.equal(m.cols,cols);
    const spread=desktopPlacement(original,cols);
    valid(spread,cols);
    assert.equal(Math.min(...spread.map(t=>t.x)),0);
    assert.equal(Math.max(...spread.map(t=>t.x+t.w)),cols);
    assert.equal(spread.find(isClock)?.x,Math.floor((cols-4)/2));
    assert.deepEqual(desktopPlacement(spread,12),saved);
  }
  assert.deepEqual(original,saved);
  const custom=original.map(t=>isClock(t)?{...t,y:2}:t);
  assert.equal(desktopPlacement(custom,17),custom);
});

test('new edge columns survive drag, key movement, settings validation, serialization and narrow adds',()=>{
  const grid=desktopMetrics(1640,800,48,48);
  const source=arrangeDesktop(tiles(),'summit');
  const icon=source.find(t=>t.kind==='app')!;
  const moved=settleWidgetDrop(source,source,icon.i,{x:14,y:0},grid.cols);
  assert.equal(moved.find(t=>t.i===icon.i)?.x,14);
  const right=settleWidgetDrop(moved,moved,'clock',{x:11,y:6},15);
  assert.equal(right.find(isClock)?.x,11);
  const left=adjustWidgetLayout(right,icon.i,-1,0,false,15);
  assert.equal(left.find(t=>t.i===icon.i)?.x,13);
  const extra=appendWidget(left,{...icon,i:'new',appId:'app.new'},4);
  assert.deepEqual(extra.slice(0,-1),left);
  const saved=withGroupLayout(defaultDesktop(),extra);
  validateDesktop(saved);
  const read=currentGroup(parseDesktop(JSON.parse(JSON.stringify(saved)))).layout;
  assert.equal(read.find(t=>t.i===icon.i)?.x,13);
  assert.equal(read.find(isClock)?.x,11);
  valid(read,15);
  assert.throws(()=>validateDesktop({...saved,groups:[{...saved.groups[0],layout:[{...icon,x:128}]}]}));
});
