import test from 'node:test';import assert from 'node:assert/strict';
import {outline,parseTable,serializeTable,minimalChange,safeHref,imageMarkup} from '../src/markdown/model.ts';
import {tsvRows} from '../src/markdown/clipboard.ts';
import {applyRawChanges} from '../src/apps/document-model.ts';
test('Markdown原文：BOM、CRLF、未知语法与未修改区域不被重写',()=>{
 const raw='\uFEFF---\r\ntitle: 原文\r\n---\r\n\r\n## 段落\r\n未知::语法\r\n';const normalized=raw.replace(/\r\n/g,'\n'),at=normalized.indexOf('未知');const result=applyRawChanges(raw,[{from:at,to:at+2,insert:'保留'}]);assert.equal(result,raw.replace('未知','保留'));assert.equal(applyRawChanges(raw,[]),raw);
 for(const [a,b] of [['😀原文','😃原文'],['长文abc','长文abxc'],['','新正文'],['正文','']]){const c=minimalChange(a,b);assert.equal(a.slice(0,c.from)+c.insert+a.slice(c.to),b);}
});
test('Markdown大纲：排除frontmatter/代码块，兼容Setext与同名标题',()=>{
 const result=outline('\uFEFF---\r\ntitle: x\r\n---\r\n# 同名\r\n\r\n```md\r\n# 不算标题\r\n```\r\n\r\n同名\r\n---\r\n');assert.deepEqual(result.map(h=>[h.level,h.text,h.key]),[[1,'同名','同名'],[2,'同名','同名-2']]);assert.equal(result[0].line,4);
});
test('Markdown表格：单元格源范围、转义分隔、行列及对齐保留有效GFM',()=>{
 const raw='| 镜头 | 证据 |\n| :--- | ---: |\n| S01 | a\\|b |';const table=parseTable(raw,100);assert(table);assert.deepEqual(table.align,['left','right']);assert.equal(table.rows[1][1].text,'a\\|b');assert.equal(raw.slice(table.rows[1][1].from-100,table.rows[1][1].to-100),'a\\|b');
 const next=serializeTable([['一','二'],['a|b','正文']],['center','right']);assert.deepEqual(parseTable(next).rows.map(r=>r.map(c=>c.text)),[['一','二'],['a\\|b','正文']]);assert.equal(parseTable('| a | b |\n| --- | --- |\n| broken |'),null);assert.equal(parseTable('a | b\n--- | ---\nc | d\\|').rows[1][1].text,'d\\|');
});
test('Markdown粘贴：TSV矩形、引号、换行与末尾空行可核对',()=>{assert.deepEqual(tsvRows('标题\t说明\r\nS01\t"带\t制表符"\r\n'),[['标题','说明'],['S01','带\t制表符']]);assert.deepEqual(tsvRows('a\t"b\nc"'),[['a','b\nc']]);assert.equal(tsvRows('普通段落'),null);});
test('Markdown资源：主动协议、控制字符与不安全图片地址被拒绝',()=>{for(const href of ['javascript:alert(1)','java\nscript:alert(1)','data:text/html,test','file:///etc/passwd','//example.test/a'])assert.equal(safeHref(href),false);assert.equal(safeHref('./素材/截图.png'),true);assert.equal(imageMarkup('./图.png','A[B]'),'![A\\[B\\]](<./图.png>)');assert.throws(()=>imageMarkup('javascript:alert(1)','图'));});

import {markdownToolbar} from '../src/markdown/toolbar.ts';
test('Markdown 工具栏固定撤销和重做，按剩余空间收纳格式按钮',()=>{
 const fit=markdownToolbar(['bold','italic','strike','bullet','link']);
 // 67px reserved for history and divider, 8px before view controls.
 assert.deepEqual([...fit(102,0)],['heading','bold','italic','strike','bullet','link','image']);
 for(const controls of [0,172,264]){
  for(let width=102;width<900;width++){
   const hidden=fit(width+controls,controls);
   assert.ok(!hidden.has('undo')&&!hidden.has('redo'));
   if(hidden.has('bold'))assert.ok(hidden.has('strike'));
   assert.deepEqual(hidden,fit(width,0));
  }
  assert.equal(fit(870,controls).size,0);
 }
});
