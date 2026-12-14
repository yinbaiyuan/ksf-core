import test from 'node:test';
import assert from 'node:assert/strict';
import {stylesForEntry} from '../server/entry-styles.mjs';

test('a card retains shared and lazy styles but does not pull in the window',()=>{
  const graph={
    window:{file:'index.js',css:['index.css'],imports:['shared']},
    card:{file:'cards/stats.js',css:['card.css'],imports:['shared'],dynamicImports:['detail']},
    shared:{file:'common.js',css:['common.css']},
    detail:{file:'detail.js',css:['detail.css'],imports:['shared','card']}
  };
  const emitted=['frontend/index.css','frontend/common.css','frontend/card.css','frontend/detail.css'];
  assert.deepEqual(stylesForEntry(graph,'frontend/cards/stats.js',emitted),[emitted[1],emitted[3],emitted[2]]);
  assert.deepEqual(stylesForEntry(graph,'frontend/index.js',emitted),[emitted[1],emitted[0]]);
  assert.throws(()=>stylesForEntry(graph,'frontend/missing.js',emitted),/Missing frontend entry/);
  assert.throws(()=>stylesForEntry(graph,'frontend/index.js',[]),/Missing frontend stylesheet/);
});
