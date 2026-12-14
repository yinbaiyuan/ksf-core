/** Generate mechanical command/schema metadata; preserve the reviewed CLI handbook. */
import fs from 'node:fs';import {COMMANDS} from '../domain/api.mjs';
const root=new URL('../',import.meta.url),manifest=JSON.parse(fs.readFileSync(new URL('manifest.json',root),'utf8')),definitions={},descriptions=new Map((manifest.cli?.commands||[]).map(x=>[x.id,x.description]));
for(const [key,fields]of Object.entries(COMMANDS))definitions[key]={type:'object',additionalProperties:false,properties:{expectedPackageDigest:{type:'string'},operationId:{type:'string'},params:{type:'object',additionalProperties:false,properties:Object.fromEntries([...fields,'ifMatch','source'].map(k=>[k,{}]))}}};
manifest.cli.commands=Object.keys(COMMANDS).map(id=>({id,description:descriptions.get(id)||id,inputSchema:'docs/schema.json#/$defs/'+id}));
fs.writeFileSync(new URL('manifest.json',root),JSON.stringify(manifest,null,2)+'\n');
fs.writeFileSync(new URL('docs/schema.json',root),JSON.stringify({$schema:'https://json-schema.org/draft/2020-12/schema',$defs:definitions},null,2)+'\n');
const file=new URL('docs/cli.md',root);let handbook=fs.existsSync(file)?fs.readFileSync(file,'utf8'):'# KSF时间管理 CLI\n\n所有业务通过应用公共CLI操作，先读当前包摘要。写入使用稳定operationId与ifMatch，未知结果先operations.get。SQLite为唯一主库，Markdown仅备份及按需导出。\n';
for(const [id,fields]of Object.entries(COMMANDS))if(!handbook.split('\n').includes('## '+id))handbook+='\n## '+id+'\n\n参数：'+(fields.join('、')||'无')+'。\n';
fs.writeFileSync(file,handbook);
