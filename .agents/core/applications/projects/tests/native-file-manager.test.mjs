import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createNativeFileManager} from '../native-file-manager.mjs';
import {createBackend} from '../backend.mjs';

test('Mac与Windows按宿主命名，中文空格及命令字符作为原样参数传给原生定位程序',async()=>{
 for(const [platform,path,command,args] of [
  ['darwin','/tmp/中文 资料/$(test);file.md','/usr/bin/open',['-R','/tmp/中文 资料/$(test);file.md']],
  ['win32','C:\\资料 文件\\样例.md','explorer.exe',['/select,','C:\\资料 文件\\样例.md']],
 ]){
  let actual;const manager=createNativeFileManager({platform,run:async(...input)=>{actual=input;}});
  assert.equal(manager.info().supported,true);assert.match(manager.info().label,platform==='darwin'?/Finder/:/资源管理器/);
  await manager.reveal(path);assert.deepEqual(actual.slice(0,2),[command,args]);assert.equal(actual[2].shell,undefined);
 }
 const unsupported=createNativeFileManager({platform:'linux',run:()=>assert.fail('不得启动')});
 assert.equal(unsupported.info().supported,false);await assert.rejects(unsupported.reveal('/tmp/a'),/不支持/);
 const failed=createNativeFileManager({run:async()=>{throw Error('启动失败');},platform:'darwin'});
 await assert.rejects(failed.reveal('/tmp/a'),/启动失败/);
});

test('后端只定位所属项目中的现存文件和目录，拒绝越界、符号链接及已删除项',async t=>{
 const root=await mkdtemp(join(tmpdir(),'ksf-native-reveal-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const directory='项目/示例',folder=join(root,directory,'资料');await mkdir(folder,{recursive:true});
 const path=directory+'/资料/中文 空格.md';await writeFile(join(root,path),'原件');await mkdir(join(root,'项目/其他'),{recursive:true});await writeFile(join(root,'项目/其他/原件.md'),'其他原件');
 await symlink(join(root,'项目/其他'),join(folder,'链接'),'dir');
 const calls=[],manager=createNativeFileManager({platform:'darwin',run:async(...args)=>calls.push(args)});
 const app=createBackend({workspace:root,dataDirectory:join(root,'data')},{nativeFiles:manager,cli:async()=>({data:{project:{directory,path:directory+'/project.md',metadata:{name:'示例'},body:''}},errors:[]})});t.after(()=>app.dispose());
 assert.equal((await app.call('file-manager.info')).label,'在 Finder 中显示');
 const params={name:'示例',scope:'current'};
 for(const item of [path,directory+'/资料'])await app.call('file.reveal',{...params,path:item});
 assert.equal(calls.length,2);assert.equal(calls[0][1][1],join(root,path));assert.equal(calls[1][1][1],folder);
 for(const item of ['../outside','项目/其他/原件.md',directory+'/缺失.md',directory+'/资料/链接/原件.md'])await assert.rejects(app.call('file.reveal',{...params,path:item}));
 assert.equal(calls.length,2);
});
