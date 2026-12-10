import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync,existsSync} from 'node:fs';import {createHash} from 'node:crypto';import {createPlantUMLRenderer} from '../server/plantuml.mjs';
const root=new URL('../../../../../',import.meta.url).pathname,jar=process.env.PLANTUML_JAR??root+'.agents/runtime-data/plantuml/plantuml.jar';
test('PlantUML refuses incomplete, multi-diagram and external-resource inputs before launching a process',async()=>{
 const renderer=createPlantUMLRenderer({workspace:root,jar:'/missing'});
 for(const code of ['no diagram','@startuml\n@enduml\n@startuml\n@enduml'])await assert.rejects(renderer.render({code}),{code:'PLANTUML_INPUT',status:400});
 await assert.rejects(renderer.render({code:'@startuml\n!include /etc/passwd\n@enduml'}),{code:'PLANTUML_RESOURCE',status:400});
 await assert.rejects(renderer.render({code:'@startuml\nA -> B\n@enduml'}),{code:'PLANTUML_UNAVAILABLE',status:503});
});
test('all four local diagrams render to SVG with original source identity and no Markdown mutation',{skip:!existsSync(jar)},async()=>{
 const file=new URL('./fixtures/plantuml-four-diagrams.md',import.meta.url),before=readFileSync(file),blocks=[...before.toString().matchAll(/```plantuml\r?\n([\s\S]*?)```/g)].map(m=>m[1].trimEnd());assert.equal(blocks.length,4);
 const renderer=createPlantUMLRenderer({workspace:root,jar}),results=await Promise.all(blocks.map(code=>renderer.render({code})));
 for(let i=0;i<4;i++){assert.match(results[i].svg,/<svg/);assert.equal(results[i].sourceHash,createHash('sha256').update(blocks[i]).digest('hex'));assert.equal(results[i].layout,'smetana');}
 assert.equal(await renderer.render({code:blocks[0]}),results[0]);assert.deepEqual(readFileSync(file),before);
});
test('real syntax failures are errors rather than successful preview pictures',{skip:!existsSync(jar)},async()=>{
 const renderer=createPlantUMLRenderer({workspace:root,jar});await assert.rejects(renderer.render({code:'@startuml\nthis is not a valid uml line ????\n@enduml'}),{code:'PLANTUML_SYNTAX',status:422});
});
