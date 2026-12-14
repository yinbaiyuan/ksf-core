import {test} from 'node:test';
import assert from 'node:assert/strict';
import {categories,matchingCategories} from '../src/desktop/settings-categories.ts';

const ids=(query:string)=>matchingCategories(query).map(item=>item.id);
test('settings search keeps category order, recognizes aliases and combines terms',()=>{
  assert.deepEqual(ids('   '),categories.map(item=>item.id));
  assert.deepEqual(ids('壁纸'),['appearance']);
  assert.deepEqual(ids('Ｄｏｃｋ  图标'),['desktop']);
  assert.deepEqual(ids('  AI   模型 '),['ai']);
  assert.deepEqual(ids('user.md'),['instance']);
  assert.deepEqual(ids('归档'),['privacy']);
  assert.deepEqual(ids('登录 启动'),['instance']);
  assert.deepEqual(ids('没有这个分类'),[]);
});

test('settings search exposes daily controls only, including no support-only destinations',()=>{
  assert.deepEqual(ids(''),['instance','appearance','desktop','ai','communication','privacy']);
  for(const label of ['更多操作','程序参数','更新 间隔','能力配置','能力参数','运行诊断','配置导出','高级外观','任务记录','分发','SDK','快速上手']){
    assert.deepEqual(ids(label),[],label);
  }
  assert.deepEqual(ids('配对'),['communication']);
  for(const term of ['桌面排列','格子','间距','桌面图标大小','恢复桌面默认'])assert.deepEqual(ids(term),[],term);
  assert.deepEqual(ids('图标大小'),['desktop']);
});

test('appearance search includes the new picture gallery and drops retired effects',()=>{
  for(const term of ['雪山','默认背景','书山初照','本地图片','风起书页','游墨','月下星轨'])assert.deepEqual(ids(term),['appearance']);
  for(const term of ['山景','侧光','布帘','冰川'])assert.deepEqual(ids(term),[]);
});
