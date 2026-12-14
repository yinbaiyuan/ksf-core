import {test} from 'node:test';
import assert from 'node:assert/strict';
import {HOST_LAUNCHER_ICON_ID} from '../../src/applications/icon-layers/keys.js';
import {defaultMaterialSettings} from '../src/material-settings.ts';
import {objectFinish,summitObject} from '../src/desktop/summit-objects.ts';
import {clockMotto,defaultClockMotto,secondsStyle,secondsArc,secondsTape,statusClockParts,withClockSettings,withSecondsStyle} from '../src/desktop/summit-time.ts';
import {backgroundIconSlots} from '../src/desktop/background-apps-model.ts';

test('the status clock uses the local day, weekday and padded seconds, including rollover',()=>{
  assert.deepEqual(statusClockParts(new Date(2026,11,14,9,40,7)),{day:'12月14日 周一',time:'09:40:07'});
  assert.deepEqual(statusClockParts(new Date(2026,0,4,23,59,59)),{day:'1月4日 周日',time:'23:59:59'});
  assert.deepEqual(statusClockParts(new Date(2026,0,4,23,59,60)),{day:'1月5日 周一',time:'00:00:00'});
  assert.deepEqual(statusClockParts(new Date(2026,11,31,24)),{day:'1月1日 周五',time:'00:00:00'});
  assert.equal(backgroundIconSlots(440),1);
  assert.ok(backgroundIconSlots(750)>=5);
});

test('the second scale advances one notch across every five-second boundary and midnight',()=>{
  for(let second=0;second<60;second++){
    const current=secondsTape(second),next=secondsTape((second+1)%60);
    const center=current.find(mark=>mark.offset===0);
    if(second%5===0)assert.equal(center?.label,String(second).padStart(2,'0'));
    else assert.equal(center,undefined);
    for(const {offset,label} of current){
      assert.match(label,/^[0-5][05]$/);
      assert.equal((second+offset+60)%60,Number(label));
      if(Math.abs(offset)<=18)assert.equal(next.find(mark=>mark.label===label)?.offset,offset-1);
    }
  }
});

test('both second scales have a common pivot at every division and between seconds',()=>{
  for(const [cx,base,pitch,limit] of [[0,24,6,18],[122,8,4,30]]){
    const arc=secondsArc(cx,base,pitch);
    assert.equal(arc.origin.split(' ')[0],cx+'px');
    const cy=Number(arc.origin.split(' ')[1].replace('px',''));
    const angle=(i:number)=>Number(arc.rotation(i).slice(7,-4));
    for(let i=-limit;i<=limit;i++){
      const [x,y,dx,dy]=arc.mark(i,base-2,4).slice(1).split(/[l ]/).map(Number);
      assert.ok(Math.abs((cx-x)*dy-(cy-y)*dx)<1e-9);
      assert.ok(Math.abs(Math.atan2(-dx,dy)-angle(i))<1e-10);
      assert.ok(Math.abs(Math.hypot(x-cx,y-cy)-(cy-base+2))<1e-9);
      for(const t of [0,.25,.5,.75,1]){
        assert.ok(Math.abs(angle(i)+t*angle(1)-angle(i+t))<1e-10);
      }
    }
    assert.equal(angle(0),0);
    assert.ok(angle(-limit)<0&&angle(limit)>0);
  }
});

test('clock style defaults to a moving scale and only updates its own configuration',()=>{
  for (const legacy of [null,undefined,{},'broken',{secondsStyle:'unknown'}]) {
    assert.equal(secondsStyle(legacy),'moving-scale');
  }
  const original={caption:'hello',secondsStyle:'moving-scale'};
  const next=withSecondsStyle(original,'moving-pointer');
  assert.equal(secondsStyle(next),'moving-pointer');
  assert.equal(secondsStyle(original),'moving-scale');
  assert.deepEqual(withSecondsStyle(next,'moving-scale'),original);
});

test('clock motto uses the original text on legacy cards and resets without losing other settings',()=>{
  for(const value of [null,undefined,{},42,{motto:false},{motto:'  '}]) {
    assert.equal(clockMotto(value),'每一步，都向更高处');
  }
  const original=Object.freeze({secondsStyle:'moving-scale',caption:'keep'});
  const changed=withClockSettings(original,'moving-pointer','  保持好奇  ');
  assert.equal(clockMotto(changed),'保持好奇');
  assert.equal(secondsStyle(changed),'moving-pointer');
  assert.equal(clockMotto(original),defaultClockMotto);
  for(const reset of ['', '   ',defaultClockMotto]) {
    assert.deepEqual(withClockSettings(changed,'moving-scale',reset),original);
  }
  assert.equal(clockMotto(changed),'保持好奇');
});

test('the launcher and each of the desktop apps have distinct, stable sheet addresses',()=>{
  const ids=[
    'com.yinbaiyuan.time-management','com.ksf.projects','com.ksf.markdown','com.ksf.knowledge',
    'com.yinbaiyuan.daily-brief','com.yinbaiyuan.daily-meeting','com.yinbaiyuan.yitang-canvas','com.yinbaiyuan.camp-tasks',
    'com.ksf.conversations','com.ksf.abilities','com.ksf.cooperation-center','com.yinbaiyuan.content-timeline',
    'com.ksf.documentation','com.ksf.app-store','com.ksf.ability-store','com.ksf.component-library',
    'com.ksf.git','com.ksf.activity-monitor','com.ksf.terminal',HOST_LAUNCHER_ICON_ID,
  ];
  assert.deepEqual(ids.map(id=>summitObject(id)?.slot),Array.from({length:20},(_,i)=>i));
  // The object supplies only artwork. The workbench owns the porcelain base.
  const faces=ids.map(id=>summitObject(id)?.style as Record<string,string>);
  assert.equal(new Set(faces.map(face=>face['--object-position'])).size,20);
  assert.equal(faces[0]['--object-position'],'0% 0%');
  assert.equal(faces[19]['--object-position'],'100% 100%');
  for (const face of faces) assert.deepEqual(Object.keys(face),['--object-position']);
  assert.equal(summitObject('org.other.terminal'),undefined);
  assert.equal(summitObject(),undefined);
});

test('artwork uses separate size-independent tilt and finish preferences',()=>{
  assert.deepEqual(objectFinish({...defaultMaterialSettings(),desktopIconTilt:-6,dockIconTilt:8,desktopIconGlassIntensity:.4,dockIconGlassIntensity:.58}),{
    '--desktop-art-tilt':'-6deg','--desktop-art-depth':.4,'--dock-art-tilt':'8deg','--dock-art-depth':.58
  });
});
