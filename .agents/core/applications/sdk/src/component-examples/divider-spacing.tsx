import {Slider} from '@ksf/sdk/slider';
import {useState,useRef,useEffect,useId,useMemo} from 'react';
import {Divider} from '@ksf/sdk/divider';
import '@ksf/sdk/component-examples/catalog-examples.css';
export function DividerSpacingExample(){const [margin,setMargin]=useState(16);return <div><Slider label="上下间距" showLabel showValue min={4} max={40} value={margin} onValueChange={setMargin} formatValue={v=>v+"px"}/><p>前面的正文</p><Divider style={{marginBlock:margin}}>分割文字</Divider><p>后面的正文</p></div>;}
