import test from 'node:test';
import assert from 'node:assert/strict';
import { startNavigation, navigation, inspectNode } from '../navigation.js';
const initial = { origin: 'all', filter: [], q: '', selected: null, focus: null, space: false, list: false };
const visit = (s, values, search = false) => navigation(s, { type: 'visit', values, search });
const back = (s) => navigation(s, { type: 'back' });
const forward = (s) => navigation(s, { type: 'forward' });
test('全图首选后单击其他节点只切详情，双击换中心再返回保留原关系', () => {
  let s = startNavigation({ ...initial, overviewKey: null });
  for (const key of ['a', 'b', 'c']) {
    s = visit(s, inspectNode(s.view, key));
    assert.equal(s.view.selected, key);
    assert.equal(s.view.overviewKey || s.view.selected, 'a');
  }
  const next = visit(s, { focus: 'c', selected: 'c', overviewKey: null });
  assert.equal(back(next).view.overviewKey, 'a');
  assert.equal(forward(back(next)).view.focus, 'c');
});
test('分层聚焦时单击不替换中心、方向、深度或相机', () => {
  const view = { ...initial, selected: 'a', focus: 'a', direction: 'out', depth: 3, cam: { pageKey: 'p' } };
  const s = visit(startNavigation(view), inspectNode(view, 'b'));
  assert.deepEqual(s.view, { ...view, selected: 'b' });
});
test('浏览视图、来源、类型、详情与跨来源聚焦可以双向逐步恢复', () => {
  let state = startNavigation(initial);
  assert.equal(back(state), state);
  assert.equal(forward(state), state);
  const snapshots = [state.view];
  for (const values of [
    { space: true },
    { list: true },
    { origin: 'source:team-a' },
    { filter: ['partner'] },
    { selected: 'a' },
    { selected: 'b', focus: 'b', list: false, origin: 'all', filter: [] },
  ]) {
    state = visit(state, values);
    snapshots.push(state.view);
  }
  for (let i = snapshots.length - 2; i >= 0; i--) {
    state = back(state);
    assert.deepEqual(state.view, snapshots[i]);
  }
  for (let i = 1; i < snapshots.length; i++) {
    state = forward(state);
    assert.deepEqual(state.view, snapshots[i]);
  }
});
test('同一轮搜索合并，失焦后再编辑另记一步，返回后新跳转清除前进记录', () => {
  let state = startNavigation(initial);
  for (const q of ['项', '项目', '项目管理搭档']) state = visit(state, { q }, true);
  assert.equal(state.past.length, 1);
  state = navigation(state, { type: 'endSearch' });
  state = visit(state, { q: '项目' }, true);
  state = back(state);
  assert.equal(state.view.q, '项目管理搭档');
  assert.equal(visit(state, { q: '项目管理搭档' }), state);
  assert.equal(forward(state).view.q, '项目');
  state = visit(state, { list: true });
  assert.equal(forward(state), state);
  assert.deepEqual(back(back(state)).view, initial);
});
test('页面内部位置变更不记历史，刷新失效对象后清空两侧历史', () => {
  let state = startNavigation(initial);
  state = visit(state, { selected: 'a' });
  state = navigation(state, { type: 'patch', values: { cam: { pageKey: 'b' } } });
  assert.equal(state.past.length, 1);
  assert.equal(forward(back(state)).view.cam.pageKey, 'b');
  assert.deepEqual(navigation(back(state), { type: 'reset', view: initial }), startNavigation(initial));
});
test('连续输入又删空不产生重复的返回步骤', () => {
  const state = visit(visit(startNavigation(initial), { q: '项目' }, true), { q: '' }, true);
  assert.equal(state.past.length, 0);
  assert.equal(back(state), state);
});
