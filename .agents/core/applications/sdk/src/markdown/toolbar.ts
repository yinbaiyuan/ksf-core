import {fitToolbar} from '../actions/toolbar-model.ts';

// History is rendered separately and never competes for space in the menu.
const iconWidth=27, gap=2, divider=9, controlsGap=8;
const historyWidth=2*iconWidth+3*gap+divider;
const priority:Record<string,number>={bold:10,italic:9,heading:8,image:7,bullet:6,link:4};
export function markdownToolbar(commands:readonly string[]){
 const items=['heading',...commands,'image'].map(id=>({
  id,group:id==='heading'?'style':'text',priority:priority[id]??0
 }));
 const widths=new Map(items.map(({id})=>[id,id==='heading'?64:iconWidth]));
 return (editorWidth:number,controlsWidth:number)=>{
  const available=Math.floor(editorWidth)-Math.ceil(controlsWidth)-controlsGap-historyWidth;
  return new Set(fitToolbar(items,widths,available,iconWidth,gap,divider));
 };
}
