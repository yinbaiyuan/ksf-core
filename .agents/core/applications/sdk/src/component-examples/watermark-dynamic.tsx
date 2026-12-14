import {Slider} from '@ksf/sdk/slider';
import {useState,useRef,useEffect,useId,useMemo} from 'react';
import {Watermark} from '@ksf/sdk/watermark';import {DemoPanel,CheckGlyph,SearchGlyph,FolderGlyph} from '@ksf/sdk/component-examples/showcase-utils';
import '@ksf/sdk/component-examples/catalog-examples.css';
export function WatermarkDynamicExample(){const [angle,setAngle]=useState(-22);return <div className='ksf-demo-stack'><Slider label="角度" showLabel showValue min={-60} max={60} value={angle} onValueChange={setAngle} formatValue={v=>v+"°"}/><Watermark content='KSF 评审' angle={angle}><DemoPanel style={{minHeight:180}}>内容随水印设置更新。</DemoPanel></Watermark></div>;}
