import test from 'node:test';
import assert from 'node:assert/strict';
import {readOpenedContextFile,fileReviewNotice} from '../context-files.js';

function fixture(){
 let text='新增正文',version='version-1',original='',unread='new-token',failure;
 const calls=[];
 const call=async(action,input)=>{
  calls.push({action,...input});
  if(action==='read')return{path:input.path,text,version,reviewOriginal:original};
  if(action==='markReviewed'){
   if(failure)throw failure;
   if(input.version!==version)throw Object.assign(Error('changed'),{code:'WORKSPACE_CONFLICT'});
   original=text;unread=null;return{path:input.path,text,version,reviewOriginal:original};
  }
  throw Error('unexpected action');
 };
 return{calls,call,get unread(){return unread;},edit(value){text=value;version='version-2';},fail(error){failure=error;}};
}
const entry={path:'项目/样例/M01/T00/新增.md',kind:'file',reason:'new',unread:'new-token'};

test('opening a new text file clears its receipt and establishes the opened version as its review baseline',async()=>{
 const f=fixture(),value=await readOpenedContextFile(entry,f.call);
 assert.equal(f.unread,null);assert.equal(value.text,'新增正文');assert.equal(value.reviewOriginal,value.text);
 assert.deepEqual(f.calls.map(c=>c.action),['read','markReviewed']);assert.equal(f.calls[1].version,'version-1');
 const reopened=await readOpenedContextFile({...entry,unread:null,reason:null},f.call);
 assert.equal(reopened.reviewOriginal,reopened.text);assert.equal(f.calls.filter(c=>c.action==='markReviewed').length,1);
});

test('modified files retain their earlier baseline and still require explicit review',async()=>{
 const f=fixture(),value=await readOpenedContextFile({...entry,reason:'updated'},f.call);
 assert.equal(value.reviewOriginal,'');assert.equal(f.unread,'new-token');assert.deepEqual(f.calls.map(c=>c.action),['read']);
});

test('automatic acknowledgement preserves protected-file read-only policy from the read response',async()=>{
 const f=fixture(),call=async(action,input)=>({...await f.call(action,input),writable:action!=='read'});
 const value=await readOpenedContextFile(entry,call);
 assert.equal(value.writable,false);assert.equal(value.reviewOriginal,value.text);assert.equal(f.unread,null);
});

test('a concurrent update is not acknowledged as read and the opened new file does not display an empty-file review',async()=>{
 const f=fixture(),call=async(action,input)=>{if(action==='markReviewed')f.edit('尚未打开的新版本');return f.call(action,input);};
 const value=await readOpenedContextFile(entry,call);
 assert.equal(f.unread,'new-token');assert.equal(value.text,'新增正文');assert.equal(value.reviewOriginal,value.text);assert.equal(value.newReadPending,true);assert.match(value.reviewWarning,/重新选中/);
 const retry=await readOpenedContextFile(entry,f.call);assert.equal(f.unread,null);assert.equal(retry.text,'尚未打开的新版本');
});

test('failed receipts retain the unread notice and interrupted selections do not acknowledge a file',async()=>{
 const f=fixture();f.fail(Error('offline'));const value=await readOpenedContextFile(entry,f.call);
 assert.equal(f.unread,'new-token');assert.equal(value.reviewOriginal,value.text);assert.match(value.reviewWarning,/重试/);
 const interrupted=fixture();await readOpenedContextFile(entry,interrupted.call,()=>false);
 assert.equal(interrupted.unread,'new-token');assert.deepEqual(interrupted.calls.map(c=>c.action),['read']);
});

test('review capacity limits stay out of ordinary reading without masking actionable warnings',()=>{
 const file={mode:'preview',entry:{},reviewWarning:'本次审阅的内容较多，此文件仅提示变化，直接显示当前正文。'};
 assert.deepEqual(fileReviewNotice(file),{});
 for(const mode of ['split','source'])assert.match(fileReviewNotice({...file,mode}).detail,/旧版/);
 assert.match(fileReviewNotice({...file,entry:{reason:'updated'}}).detail,/旧版/);
 assert.deepEqual(fileReviewNotice({...file,mode:'source',original:''}),{});
 for(const warning of ['文件刚有更新，请重新选中查看。','无法读取原件']){
  assert.equal(fileReviewNotice({...file,reviewWarning:warning}).warning,warning);
 }
});
