import {Slider} from '@ksf/sdk/slider';
import {useState,useRef,useEffect,useId,useMemo} from 'react';
import {Steps} from '@ksf/sdk/steps';
import {DemoPanel,SearchGlyph,CheckGlyph,FolderGlyph,ArrowGlyph} from '@ksf/sdk/component-examples/showcase-utils';

import '@ksf/sdk/component-examples/catalog-examples.css';
export function StepsBelowExample(){const [progress,setProgress]=useState(45);return <div className='ksf-demo-stack'><Steps current={1} labelPlacement='below' progress={progress} items={[{id:'input',title:'填写资料',description:'补充项目基本信息'},{id:'review',title:'检查内容',description:'核对关键字段'},{id:'done',title:'完成提交',description:'查看处理结果'}]}/><Slider label="步骤进度" showLabel showValue min={0} max={100} value={progress} onValueChange={setProgress} formatValue={v=>v+"%"}/></div>;}
