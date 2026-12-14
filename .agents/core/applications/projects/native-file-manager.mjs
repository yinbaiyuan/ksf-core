import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const execute=promisify(execFile);

export function createNativeFileManager({platform=process.platform,run=execute}={}){
 const label=platform==='darwin'?'在 Finder 中显示':platform==='win32'?'在资源管理器中显示':'在文件管理器中显示';
 const supported=['darwin','win32'].includes(platform);
 return {
  info:()=>({label,supported}),
  async reveal(path){
   if(!supported)throw Error('当前系统暂不支持文件定位。');
   // Pass the complete path as an argument; never interpret filenames as shell code.
   await run(platform==='darwin'?'/usr/bin/open':'explorer.exe',platform==='darwin'?['-R',path]:['/select,',path],{timeout:10000,windowsHide:true});
   return {label};
  },
 };
}
