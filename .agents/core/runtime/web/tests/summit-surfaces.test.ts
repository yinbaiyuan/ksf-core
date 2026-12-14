import {test} from 'node:test';
import assert from 'node:assert/strict';
import {themeColors, themeMetrics} from '@ksf/sdk/theme';
import {summitMaterial} from '../src/desktop/summit-material.ts';
import {keyPose} from '../src/desktop/summit-motion.ts';

test('desktop and portalled menus share a closed set of SDK surfaces',()=>{
  for (const theme of ['light','dark'] as const) {
    const material=summitMaterial('host-theme-'+theme) as Record<string,string>;
    assert.equal(material['--desk-ink'], themeColors[theme].foreground);
    assert.equal(material['--desk-accent'], themeColors[theme].primary);
    for (const [name,value] of Object.entries(material)) {
      assert(name.startsWith('--desk-'));
      assert(!value.includes('var(--ksf-'),name);
      // Light positions with explicit CSS fallbacks are optional.
      for (const [,ref] of value.matchAll(/var\((--[\w-]+)\)/g)) assert(ref in material,name+' needs '+ref);
    }
    assert.deepEqual(['sm','md','lg'].map(size=>material['--desk-size-'+size]),['24px','32px','40px']);
    assert.deepEqual(['press','change','settle','finish'].map(key=>material['--desk-motion-'+key]),['80ms','160ms','240ms','320ms']);
  }
});

test('key pressure follows the contact point, clamps touch and limits travel on wide keys',()=>{
  assert.deepEqual(keyPose(16,16,32,32),{pitch:0,yaw:0,light:'50% 50%'});
  assert.deepEqual(keyPose(-4,-2,32,32),{pitch:3,yaw:-3,light:'90% 90%'});
  assert.deepEqual(keyPose(40,40,32,32),{pitch:-3,yaw:3,light:'10% 10%'});
  const bottom=keyPose(144,24,192,32);
  const top=keyPose(48,8,192,32);
  assert(bottom.yaw>0 && bottom.yaw<.5);
  assert.equal(bottom.pitch,-top.pitch);
  assert.equal(bottom.yaw,-top.yaw);
});

test('light workbench sheets, keys and recesses use neutral whites without recolouring graphite',()=>{
  const light=summitMaterial('host-theme-light') as Record<string,string>;
  const dark=summitMaterial('host-theme-dark') as Record<string,string>;
  assert.equal(light['--desk-paper'],'#ffffff');
  for (const key of ['stock','paper','page','deck','face','well'] as const) {
    const value=light['--desk-'+key];
    for(const [,r,g,b] of value.matchAll(/#([\da-f]{2})([\da-f]{2})([\da-f]{2})/gi)){
      assert(parseInt(r,16)<=parseInt(g,16) && parseInt(g,16)<=parseInt(b,16),key+' has a warm cast');
    }
    assert.equal(dark['--desk-'+key],themeMetrics[key].replaceAll('var(--ksf-', 'var(--desk-'));
  }
});
