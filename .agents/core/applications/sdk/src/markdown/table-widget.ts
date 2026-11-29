import {WidgetType,type EditorView} from '@codemirror/view';
import {parseTable,serializeTable,escapeCell,type MarkdownTable} from './model';

type Control={table:MarkdownTable;view:EditorView;readOnly:boolean;row:number;col:number;active:HTMLInputElement|null;composing:boolean;notify:(active:boolean)=>void;update:(table:MarkdownTable,readonly:boolean)=>void};
const controllers=new WeakMap<HTMLElement,Control>();
export class TableWidget extends WidgetType {
 constructor(readonly source:string,readonly from:number,readonly readOnly:boolean,readonly onComposition:(active:boolean)=>void=()=>{}){super();}
 eq(other:TableWidget){return this.source===other.source&&this.from===other.from&&this.readOnly===other.readOnly;}
 updateDOM(dom:HTMLElement,view:EditorView){const c=controllers.get(dom),table=parseTable(this.source,this.from);if(!c||!table)return false;c.view=view;c.update(table,this.readOnly);return true;}
 toDOM(view:EditorView){
  const dom=document.createElement('div');dom.className='ksf-md-table';dom.setAttribute('role','group');dom.setAttribute('aria-label','Markdown表格');
  const tools=document.createElement('div');tools.className='ksf-md-table-tools';tools.setAttribute('aria-label','表格行列操作');
  const scroll=document.createElement('div');scroll.className='ksf-md-table-scroll';const tableEl=document.createElement('table');scroll.append(tableEl);dom.append(tools,scroll);
  const c:Control={table:parseTable(this.source,this.from)!,view,readOnly:this.readOnly,row:0,col:0,active:null,composing:false,notify:this.onComposition,update:()=>{}};controllers.set(dom,c);
  function replace(rows:string[][],align=c.table.align){if(c.readOnly||c.view.composing)return;const t=c.table;c.view.dispatch({changes:{from:t.from,to:t.to,insert:serializeTable(rows,align)},userEvent:'input.table'});}
  function focus(row:number,col:number){const cell=tableEl.rows[row]?.cells[col];cell?.focus();cell?.click();}
  function action(label:string,fn:()=>void){const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-label',label);b.addEventListener('mousedown',e=>e.preventDefault());b.onclick=()=>{if(!c.readOnly&&!c.view.composing)fn();};tools.append(b);return b;}
  const values=()=>c.table.rows.map(r=>r.map(cell=>cell.text));
  action('上方插行',()=>{if(c.row===0)return;const rows=values();rows.splice(c.row,0,rows[0].map(()=>''));replace(rows);focus(c.row,c.col);});
  action('下方插行',()=>{const rows=values();rows.splice(c.row+1,0,rows[0].map(()=>''));replace(rows);focus(c.row+1,c.col);});
  const deleteRow=action('删除此行',()=>{if(c.row===0)return;const rows=values();rows.splice(c.row,1);replace(rows);focus(Math.min(c.row,rows.length-1),c.col);});
  action('左侧插列',()=>{const rows=values(),align=[...c.table.align];rows.forEach(r=>r.splice(c.col,0,''));align.splice(c.col,0,'none');replace(rows,align);focus(c.row,c.col);});
  action('右侧插列',()=>{const rows=values(),align=[...c.table.align];rows.forEach(r=>r.splice(c.col+1,0,''));align.splice(c.col+1,0,'none');replace(rows,align);focus(c.row,c.col+1);});
  const deleteCol=action('删除此列',()=>{if(c.table.align.length<=1)return;const rows=values(),align=[...c.table.align];rows.forEach(r=>r.splice(c.col,1));align.splice(c.col,1);replace(rows,align);focus(c.row,Math.min(c.col,align.length-1));});
  const select=document.createElement('select');select.setAttribute('aria-label','当前列对齐');for(const [v,label] of [['none','默认对齐'],['left','左对齐'],['center','居中'],['right','右对齐']]){const o=document.createElement('option');o.value=v;o.textContent=label;select.append(o);}select.onchange=()=>{const align=[...c.table.align];align[c.col]=select.value as typeof align[number];replace(values(),align);};tools.append(select);
  function buttons(){deleteRow.disabled=c.readOnly||c.row===0;deleteCol.disabled=c.readOnly||c.table.align.length<=1;select.value=c.table.align[c.col]??'none';}
  function edit(cell:HTMLTableCellElement,row:number,col:number){
   c.row=row;c.col=col;buttons();if(c.readOnly||c.active&&c.active===cell.firstElementChild)return;
   c.active?.blur();const input=document.createElement('input');input.className='ksf-md-table-input';input.type='text';input.value=c.table.rows[row][col].text;input.setAttribute('aria-label',`第${row+1}行第${col+1}列`);c.active=input;cell.replaceChildren(input);input.focus();
   const commit=()=>{if(input.isConnected&&!c.readOnly&&!c.composing){const target=c.table.rows[row]?.[col];if(target)c.view.dispatch({changes:{from:target.from,to:target.to,insert:escapeCell(input.value)},userEvent:'input.table'});}};
   input.oninput=commit;input.addEventListener('compositionstart',()=>{c.composing=true;c.notify(true);});input.addEventListener('compositionend',()=>{c.composing=false;commit();c.notify(false);});
   input.onkeydown=e=>{
    if(e.isComposing||e.keyCode===229)return;
    if((e.metaKey||e.ctrlKey)&&['z','y','s','f'].includes(e.key.toLowerCase())){e.preventDefault();if(e.key.toLowerCase()==='s')c.view.contentDOM.dispatchEvent(new KeyboardEvent('keydown',{key:'s',metaKey:e.metaKey,ctrlKey:e.ctrlKey,bubbles:true}));else if(e.key.toLowerCase()==='f'){c.view.focus();c.view.contentDOM.dispatchEvent(new KeyboardEvent('keydown',{key:'f',metaKey:e.metaKey,ctrlKey:e.ctrlKey,bubbles:true}));}else {const command=e.key.toLowerCase()==='y'||e.shiftKey?'redo':'undo';void import('@codemirror/commands').then(m=>{m[command](c.view);});}return;}
    if(e.key==='Escape'){e.preventDefault();input.blur();c.view.focus();return;}
    if(e.key!=='Tab'&&e.key!=='Enter')return;
    let next=e.key==='Enter'?(row+1)*c.table.align.length+col:row*c.table.align.length+col+(e.shiftKey?-1:1);
    if(next<0)return;e.preventDefault();input.blur();
    if(next>=c.table.rows.length*c.table.align.length){const rows=values();rows.push(rows[0].map(()=>''));replace(rows);}
    focus(Math.floor(next/c.table.align.length),next%c.table.align.length);
   };
   input.onblur=()=>{if(c.active===input)c.active=null;if(input.parentElement===cell)cell.textContent=c.table.rows[row]?.[col]?.text??'';};
  }
  c.update=(table,readOnly)=>{
   const sameShape=c.table.rows.length===table.rows.length&&c.table.align.length===table.align.length;c.table=table;c.readOnly=readOnly;if(readOnly)c.active?.blur();
   if(!sameShape||!tableEl.rows.length){c.active=null;tableEl.replaceChildren();table.rows.forEach((r,row)=>{const tr=tableEl.insertRow();r.forEach((v,col)=>{const cell=document.createElement(row===0?'th':'td');cell.tabIndex=0;cell.textContent=v.text;cell.setAttribute('aria-label',`第${row+1}行第${col+1}列：${v.text||'空白'}`);cell.onmousedown=e=>{if(e.target===cell&&e.button===0&&!c.readOnly){e.preventDefault();edit(cell,row,col);}};cell.onclick=e=>{if(e.target===cell){e.preventDefault();edit(cell,row,col);}};cell.onkeydown=e=>{if(e.target!==cell)return;if(e.key==='Enter'||e.key==='F2'){e.preventDefault();edit(cell,row,col);}};cell.onfocus=()=>{c.row=row;c.col=col;buttons();};tr.append(cell);});});}
   else table.rows.forEach((r,row)=>r.forEach((v,col)=>{const cell=tableEl.rows[row].cells[col];if(c.active&&c.active===cell.firstElementChild){if(c.active.value!==v.text){const pos=c.active.selectionStart;c.active.value=v.text;c.active.setSelectionRange(Math.min(pos??0,v.text.length),Math.min(pos??0,v.text.length));}}else cell.textContent=v.text;}));
   table.rows.forEach((r,row)=>r.forEach((_,col)=>{const cell=tableEl.rows[row].cells[col];cell.setAttribute('aria-label',`第${row+1}行第${col+1}列：${r[col].text||'空白'}`);cell.style.textAlign=table.align[col]==='none'?'':table.align[col];}));
   for(const b of tools.querySelectorAll<HTMLButtonElement|HTMLSelectElement>('button,select'))b.disabled=readOnly;tools.hidden=readOnly;buttons();
  };c.update(c.table,c.readOnly);return dom;
 }
 ignoreEvent(){return true;}
 destroy(dom:HTMLElement){const c=controllers.get(dom);if(c?.composing)c.notify(false);controllers.delete(dom);}
}
