import {Slider} from '@ksf/sdk/slider';
import {useState,useRef,useEffect,useId,useMemo} from 'react';
import {Grid,GridItem} from '@ksf/sdk/grid';
import {DemoPanel} from '@ksf/sdk/component-examples/showcase-utils';

import '@ksf/sdk/component-examples/catalog-examples.css';
export function GridGapsExample(){const [gap,setGap]=useState(16);return <div className='ksf-demo-stack'><Slider label="间隔" showLabel showValue min={0} max={32} value={gap} onValueChange={setGap} formatValue={v=>v+"px"}/><Grid columns={3} gap={`${gap}px ${gap/2}px`}>{Array.from({length:6},(_,i)=><DemoPanel key={i} emphasis>{i+1}</DemoPanel>)}</Grid></div>;}
