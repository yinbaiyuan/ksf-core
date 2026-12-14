import {useState,useRef} from 'react';
import {ColorPicker} from '@ksf/sdk/color-picker';
import {Button} from '@ksf/sdk/button';
import '@ksf/sdk/component-examples/catalog-examples.css';
export function ColorPickerBasicExample(){const [value,setValue]=useState('#005fb8');return <div className='ksf-demo-stack'><ColorPicker presentation="swatches" aria-label="画布预置颜色" presets={['#334362','#005fb8','#7253cc','#138b84','#de8a29','#e05761']} value={value} onValueChange={setValue}/><ColorPicker label='画布颜色' value={value} onValueChange={setValue}/><div style={{height:64,borderRadius:6,background:value}} aria-label='所选颜色预览'/></div>;}
