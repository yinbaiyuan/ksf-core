import {serializeTable} from './model.ts';
export function tsvRows(text:string):string[][]|null{
 if(!text.includes('\t'))return null;const rows:string[][]=[[]];let value='',quoted=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else if(quoted||!value)quoted=!quoted;else value+=c;}else if(!quoted&&(c==='\t'||c==='\n'||c==='\r')){rows.at(-1)!.push(value);value='';if(c==='\r'&&text[i+1]==='\n')i++;if(c!=='\t')rows.push([]);}else value+=c;}
 rows.at(-1)!.push(value);if(rows.length>1&&rows.at(-1)!.length===1&&!rows.at(-1)![0])rows.pop();return rows;
}
export async function clipboardTable(html:string,text:string):Promise<{markdown:string;lossy:boolean}|null>{
 const tsv=tsvRows(text);
 if(html&&/<table[\s>]/i.test(html)){
  const {default:purify}=await import('dompurify');const safe=purify.sanitize(html,{ALLOWED_TAGS:['table','thead','tbody','tfoot','tr','th','td','p','br','b','strong','i','em','a','code'],ALLOWED_ATTR:['rowspan','colspan']});
  const template=document.createElement('template');template.innerHTML=safe;const table=template.content.querySelector('table');if(!table)return null;
  const rows:string[][]=[];let lossy=template.content.querySelectorAll('table').length!==1;
  for(const tr of Array.from(table.rows)){
   const row:string[]=[];for(const cell of Array.from(tr.cells)){
    const colspan=Math.min(100,Math.max(1,Number(cell.getAttribute('colspan'))||1)),rowspan=Math.max(1,Number(cell.getAttribute('rowspan'))||1);if(colspan>1||rowspan>1||cell.querySelector('br,p,table'))lossy=true;
    row.push(cell.textContent?.replace(/\s+/g,' ').trim()??'');for(let n=1;n<colspan;n++)row.push('');
   }rows.push(row);
  }
  if(!rows.length)return null;const columns=Math.max(...rows.map(r=>r.length));if(columns>100||rows.length>1000)throw Error('表格过大，请分段粘贴。');if(rows.some(r=>r.length!==columns))lossy=true;rows.forEach(r=>{while(r.length<columns)r.push('');});return {markdown:serializeTable(rows),lossy};
 }
 if(!tsv)return null;const columns=Math.max(...tsv.map(r=>r.length));if(columns>100||tsv.length>1000)throw Error('表格过大，请分段粘贴。');const lossy=tsv.some(r=>r.length!==columns||r.some(c=>/[\r\n]/.test(c)));tsv.forEach(r=>{while(r.length<columns)r.push('');});return {markdown:serializeTable(tsv),lossy};
}
