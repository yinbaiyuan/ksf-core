import {parser, GFM} from '@lezer/markdown';

const syntax = parser.configure(GFM);
export type Heading = {level:number; text:string; line:number; from:number; key:string};
export function outline(text:string):Heading[] {
  const source=text.replace(/\r\n?/g,'\n'), front=source.match(/^\uFEFF?---\n[\s\S]*?\n---(?:\n|$)/)?.[0]??'';
  const starts=[0];for(let at=source.indexOf('\n');at>=0;at=source.indexOf('\n',at+1))starts.push(at+1);
  const lineAt=(at:number)=>{let low=0,high=starts.length;while(low+1<high){const middle=(low+high)>>1;if(starts[middle]<=at)low=middle;else high=middle;}return low+1;};
  const headings:Heading[]=[], used=new Map<string,number>();
  syntax.parse(source.slice(front.length)).iterate({enter(node){
    const match=/^(?:ATX|Setext)Heading([1-6])$/.exec(node.name);if(!match)return;
    const from=node.from+front.length;
    const title=source.slice(from,node.to+front.length).replace(/^ {0,3}#{1,6}(?:[ \t]+|$)/,'').replace(/[ \t]+#+[ \t]*$/,'').replace(/\n[ \t]*[=-]+[ \t]*$/,'').trim();
    const plain=title.replace(/!\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/[*~`]/g,'');
    const base=plain.trim().toLocaleLowerCase().replace(/[^\p{L}\p{N}_\s-]/gu,'').replace(/\s+/g,'-')||'section', n=(used.get(base)??0)+1;used.set(base,n);
    headings.push({level:Number(match[1]),text:plain||'（空标题）',line:lineAt(from),from,key:n===1?base:base+'-'+n});return false;
  }});return headings;
}
export type Cell={text:string;from:number;to:number};
export type MarkdownTable={from:number;to:number;rows:Cell[][];align:('left'|'center'|'right'|'none')[];lines:string[]};
function cells(line:string,from:number):Cell[]{
  const edges:number[]=[];let escaped=false;
  for(let i=0;i<line.length;i++){if(line[i]==='|'&&!escaped)edges.push(i);escaped=line[i]==='\\'?!escaped:false;}
  const start=/^\s*\|/.test(line)?edges.shift()!+1:0,end=edges.at(-1)===line.trimEnd().length-1?edges.pop()!:line.length;
  const bounds=[start-1,...edges,end];return bounds.slice(0,-1).map((p,i)=>{const a=p+1,b=bounds[i+1],raw=line.slice(a,b),lead=/^\s*/.exec(raw)![0].length,tail=/\s*$/.exec(raw)![0].length;return {text:raw.trim(),from:from+a+lead,to:from+Math.max(a+lead,b-tail)};});
}
export function parseTable(text:string,from=0):MarkdownTable|null{
  const lines=text.replace(/\n$/,'').split('\n');if(lines.length<2)return null;
  const rows:Cell[][]=[];let at=from;for(const line of lines){rows.push(cells(line,at));at+=line.length+1;}
  const rule=rows[1];if(!rule.length||!rule.every(c=>/^:?-{3,}:?$/.test(c.text)))return null;
  const count=rule.length;if(rows[0].length!==count||rows.slice(2).some(r=>r.length!==count))return null;
  const align=rule.map(c=>c.text.startsWith(':')&&c.text.endsWith(':')?'center':c.text.endsWith(':')?'right':c.text.startsWith(':')?'left':'none') as MarkdownTable['align'];
  return {from,to:from+text.replace(/\n$/,'').length,rows:[rows[0],...rows.slice(2)],align,lines};
}
export function escapeCell(value:string){return value.replace(/\r\n?|\n/g,' ').replace(/(?<!\\)\|/g,'\\|');}
export function serializeTable(rows:string[][],align:MarkdownTable['align']=[]):string{
  if(!rows.length||!rows[0].length)return '';
  const count=rows[0].length,line=(r:string[])=>'| '+Array.from({length:count},(_,i)=>escapeCell(r[i]??'')).join(' | ')+' |';
  const rules=Array.from({length:count},(_,i)=>align[i]==='center'?':---:':align[i]==='left'?':---':align[i]==='right'?'---:':'---');
  return [line(rows[0]),line(rules),...rows.slice(1).map(line)].join('\n');
}
export function minimalChange(previous:string,next:string){
  let from=0;while(from<previous.length&&from<next.length&&previous[from]===next[from])from++;
  let end=previous.length,to=next.length;while(end>from&&to>from&&previous[end-1]===next[to-1]){end--;to--;}
  // Never split a UTF-16 pair at the start boundary.
  if(from>0&&/[\uD800-\uDBFF]/.test(previous[from-1]))from--;
  return {from,to:end,insert:next.slice(from,to)};
}
export function safeHref(href:string){const value=href.replace(/[\u0000-\u0020\u007f-\u009f]/g,'');if(value.startsWith('//'))return false;const protocol=/^([a-z][a-z\d+.-]*):/i.exec(value);return !protocol||/^(?:https?|mailto|tel)$/i.test(protocol[1]);}
export function imageMarkup(href:string,alt:string){
  if(!safeHref(href)||/[\r\n<>]/.test(href))throw Error('图片地址不受支持。');
  return '!['+alt.replace(/[\[\]\\]/g,'\\$&').replace(/\r\n?|\n/g,' ')+'](<'+href+'>)';
}
