import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultDesktop, type DesktopPreferences, type WidgetLayout} from '../src/desktop-model.ts';
import {clockCard} from '../src/desktop/summit-model.ts';
import {desktopStripRange, dockDesktops, dockPreviewColumns, dockPreviewLeft, splitGeometry, snapEdge, transferTile, changedLayouts, undoLayouts, dropConflict} from '../src/desktop/workspace-model.ts';

test('the strip stays bounded and the active desktop keeps its catalog number',()=>{
  for(const [width,limit] of [[1440,4],[950,3],[740,2],[390,1]]) {
    for(const count of [1,2,5,24])for(let current=0;current<count;current++){
      const {start,end}=desktopStripRange(count,current,width);
      assert(start>=0 && end<=count && end-start<=limit);
      assert(start<=current && current<end);
      for(let i=start;i<end;i++)assert.deepEqual(desktopStripRange(count,i,width),{start,end});
    }
  }
});
test('resize keeps the shared gap, two positive widths and the full area even after shrinking',()=>{
  for(const width of [1512,1237,650,375,147])for(const ratio of [.5,.32,.71,-2,3]){
    const {left,right,gap,minimum}=splitGeometry({width,height:820},ratio);
    assert.equal(gap,6);assert.equal(right.x+right.width,width);assert.equal(right.x-left.width,gap);
    assert(left.width>=minimum && right.width>=minimum);assert.equal(left.height,right.height);
    if(ratio===.5)assert(Math.abs(left.width-right.width)<=1);
  }
});
test('snap only at the top and side edges',()=>{
  assert.equal(snapEdge(1,32,1500,32),'left');
  assert.equal(snapEdge(1498,100,1500,32),'right');
  assert.equal(snapEdge(900,34,1500,32),'max');
  assert.equal(snapEdge(900,800,1500,32),null);
});
const icon:WidgetLayout={kind:'app',i:'app-one',appId:'com.example.one',x:11,y:0,w:1,h:1};
function prefs():DesktopPreferences {
  const value=defaultDesktop();
  value.groups[0].layout=[icon,{...clockCard('clock-a'),config:{motto:'山'}},{i:'card',appId:'a',cardId:'stats',x:5,y:3,w:4,h:2,config:{metric:'tasks'}}];
  value.groups.push({id:'two',name:'第二屏',icon:'grid',layout:[{i:'first',x:0,y:0,w:4,h:3}]});
  return value;
}
test('moving apps, clocks and cards does not rewrite unrelated settings or lose config',()=>{
  for(const id of ['app-one','clock-a','card']){
    const value=prefs(),copy=structuredClone(value),from=value.groups[0].layout.find(v=>v.i===id)!;
    const result=transferTile(value,id,'two'), moved=result.groups[1].layout[1];
    assert.deepEqual(value,copy);assert.equal(result.groups[0].layout.length,2);
    assert.equal(moved.i,id);assert.deepEqual(moved.config,from.config);assert.equal(moved.w,from.w);
    assert(moved.x>=4 || moved.y>=3);
    const changes=changedLayouts(value,result);
    assert.equal(changes.length,2);
    const latest={...result,activeGroupId:'two',dock:{iconSize:48}};
    assert.deepEqual(undoLayouts(latest,changes),{...value,activeGroupId:'two',dock:{iconSize:48}});
    latest.groups[1].layout[1]={...moved,config:{other:true}};
    assert.equal(undoLayouts(latest,changes),latest);
  }
});
test('blocked moves keep source intact and cannot overflow destination',()=>{
  const value=prefs();
  value.groups[1].layout.push({...icon,i:'app-two'},clockCard('clock-b'));
  for(const [id,to] of [['app-one','two'],['clock-a','two'],['missing','two'],['card','missing'],['card','home']])
    assert.equal(transferTile(value,id,to),value);
  assert.equal(dropConflict(Array(200).fill(icon),clockCard('clock-a')),'桌面已满');
});

test('Dock groups live windows once per desktop in catalog order regardless of window order',()=>{
  const groups=['a','b','c','d'].map(id=>({id}));
  const frames=[
    {groupId:'c',minimized:true,z:8},
    {groupId:'d',minimized:true,z:4},
    {groupId:'a',minimized:false,z:5},
    {groupId:'c',minimized:false,z:2},
    {groupId:'c',minimized:false,z:7},
    {groupId:'deleted',minimized:false,z:6},
  ];
  const tiles=dockDesktops(groups,frames);
  assert.deepEqual(tiles.map(t=>t.group.id),['a','c','d']);
  assert.deepEqual(tiles[1].local.map(w=>w.z),[8,7,2]);
  assert.equal(tiles[1].target,frames[4]);
  assert.equal(tiles[2].target,frames[1]);
  assert.equal(frames[2].groupId,'a');
  assert.deepEqual(dockDesktops(groups,[]),[]);
  assert.deepEqual(dockDesktops([...groups].reverse(),frames).map(t=>t.group.id),['d','c','a']);
});

test('Dock wraps only when the aligned row would cross the viewport',()=>{
  assert.equal(dockPreviewColumns(3,2,660,1440,192),3);
  assert.equal(dockPreviewColumns(3,2,312,740,192),2);
  assert.equal(dockPreviewColumns(3,0,428,740,192),2);
  assert.equal(dockPreviewColumns(2,1,200,480,192),1);
});
test('Dock aligns the local tile over the icon and keeps the picker on screen',()=>{
  assert.equal(dockPreviewLeft(600,406,1200,107),493);
  assert.equal(dockPreviewLeft(600,406,1200,299),301);
  assert.equal(dockPreviewLeft(600,406,1200),397);
  assert.equal(dockPreviewLeft(120,406,1200,299),8);
  assert.equal(dockPreviewLeft(1150,406,1200,107),786);
});
