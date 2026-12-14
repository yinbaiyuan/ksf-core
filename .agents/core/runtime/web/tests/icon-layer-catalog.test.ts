import test from 'node:test';import assert from 'node:assert/strict';
import {iconLayerCatalog as catalog,workbenchForeground} from '../src/desktop/icon-layer-catalog.ts';
import type {ApplicationSnapshot,IconLayers} from '../src/apps/application-model.ts';
const a='a'.repeat(64),b='b'.repeat(64),layer:IconLayers={status:'ready',sourceDigest:a,processorVersion:'1.0.1',releaseDigest:a,foreground:{url:'/api/apps/icon-layer?key='+a+'&digest='+a,sha256:a},background:{colors:['#aabbcc','#112233'],angle:135}};
const snapshot=(layers?:Record<string,IconLayers>,digest=a)=>({sources:[],installed:[{id:'com.example.icon',active:{digest}}],instances:[],revision:1,iconLayers:layers} as unknown as ApplicationSnapshot);
test('host layer updates do not need an application release change and never display a pending release',()=>{catalog.replace(snapshot({'com.example.icon':{...layer,status:'processing'}}));assert.equal(catalog.get('com.example.icon')?.status,'processing');const revision=catalog.snapshot();catalog.replace(snapshot({'com.example.icon':layer}));assert.ok(catalog.snapshot()>revision);assert.equal(catalog.get('com.example.icon')?.status,'ready');catalog.replace(snapshot({'com.example.icon':{...layer,releaseDigest:b}}));assert.equal(catalog.get('com.example.icon'),undefined);});
test('older hosts without iconLayers remain compatible and host-only stores need no installed record',()=>{catalog.replace(snapshot({'com.ksf.app-store':{...layer,releaseDigest:undefined}}));assert.equal(catalog.get('com.ksf.app-store')?.status,'ready');catalog.replace(snapshot());assert.equal(catalog.get('com.ksf.app-store'),undefined);});
test('an older local PNG listing remains the desktop fallback when the packaged listing is empty',()=>{const value=snapshot({'com.example.icon':{...layer,status:'fallback',reason:'complex-background'}});value.installed[0].active={...value.installed[0].active,manifest:{id:'com.example.icon',name:'Local PNG'} as never,source:{id:'local-app',name:'local',url:'local-app:'},listing:{}};value.installed[0].local={sequence:1,listing:{icon:{url:'media/'+a+'.png',size:100,sha256:a}}};catalog.replace(value);assert.equal(catalog.original('com.example.icon')?.display.listing?.icon?.sha256,a);});

test('the workbench can use a foreground alone and ignores packaged background colours',()=>{
  const {background,...object}=layer;
  assert.equal(workbenchForeground(object),layer.foreground?.url);
  assert.equal(workbenchForeground(layer),workbenchForeground(object));
  assert.equal(workbenchForeground({...object,invalid:true}),undefined);
  assert.equal(workbenchForeground({...object,status:'processing'}),undefined);
  assert.equal(workbenchForeground({...object,foreground:{url:'https://example.org/icon.png',sha256:a}}),undefined);
  assert.equal(workbenchForeground({...object,foreground:{url:layer.foreground!.url,sha256:b}}),undefined);
});
