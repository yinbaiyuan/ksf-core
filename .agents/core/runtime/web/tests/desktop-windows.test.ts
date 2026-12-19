import {test} from 'node:test';
import assert from 'node:assert/strict';
import {desktopWindows,frameBounds,recoverWindowGroups,splitGeometry,thumbnailBounds} from '../src/desktop/workspace-model.ts';
import {parseDocumentWindowSet} from '../../../applications/sdk/src/shared/document-session.js';

const area={width:1200,height:800};
const bounds={x:80,y:20,width:720,height:580};
const base={appId:'com.ksf.example',search:'',minimized:false,mode:'normal' as const,bounds,normal:bounds};
const windows=[
 {...base,id:'one',groupId:'a',z:1},
 {...base,id:'two',groupId:'a',z:4},
 {...base,id:'other',groupId:'b',z:10},
 {...base,id:'hidden',groupId:'a',z:11,minimized:true}
];

test('returning to a desktop selects its top visible window and leaves minimized windows alone',()=>{
 const visible=(id:string)=>desktopWindows(windows,id).map(w=>w.id);
 assert.deepEqual(visible('a'),['two','one']);
 assert.deepEqual(visible('b'),['other']);
 assert.deepEqual(visible('empty'),[]);
 assert.deepEqual(visible('a'),['two','one']);
 assert.deepEqual(windows.map(w=>w.minimized),[false,false,false,true]);
});

test('host recovery preserves desktop ownership and accepts older records without a group',()=>{
 const record={schemaVersion:1,frontendReleaseId:'f'.repeat(64),activeId:'two',desktop:false,activeGroupId:'a',windows};
 assert.deepEqual(parseDocumentWindowSet(record).windows,windows);
 const {groupId,...legacy}=windows[0];
 const previous=parseDocumentWindowSet({...record,windows:[legacy,...windows.slice(1)]});
 const groups=[{id:'b'},{id:'a'}];
 assert.deepEqual(recoverWindowGroups(previous.windows,groups,'b',previous.activeGroupId),windows);
 const moved=recoverWindowGroups(windows,[groups[0]],'b');
 assert.ok(moved.every(w=>w.groupId==='b'));
 assert.deepEqual(moved.map(w=>w.id),windows.map(w=>w.id));
 for(const bad of [null,0,'','x'.repeat(201)])assert.throws(()=>parseDocumentWindowSet({...record,windows:windows.map(w=>({...w,groupId:bad}))}));
});

test('previews follow fitted normal, maximized, and asymmetric split windows',()=>{
 const split=splitGeometry(area,.37);
 assert.deepEqual(frameBounds(base,area,.37),bounds);
 const max=frameBounds({...base,mode:'max'},area,.37);
 assert.deepEqual(max,{x:0,y:0,...area});
 const frames=(['left','right'] as const).map(mode=>frameBounds({...base,mode},area,.37));
 assert.deepEqual(frames,[split.left,split.right]);
 const [left,right]=thumbnailBounds(frames,area);
 assert.equal(left.width,split.left.width/area.width);
 assert.equal(right.x,split.right.x/area.width);
 assert.ok(left.width<right.x);
});

test('fully overlapping frames remain distinguishable within the thumbnail',()=>{
 const max={x:0,y:0,...area};
 const frames=thumbnailBounds([max,max,max],area);
 assert.ok(frames[0].x<frames[1].x&&frames[1].x<frames[2].x);
 assert.ok(frames.every(box=>box.x>=0&&box.y>=0&&box.x+box.width<=1&&box.y+box.height<=1));
});
