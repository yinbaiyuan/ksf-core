import {EditorSelection} from '@codemirror/state';
import {syntaxTree} from '@codemirror/language';
import type {EditorView} from '@codemirror/view';
import {undo,redo,undoDepth,redoDepth} from '@codemirror/commands';
import {openSearchPanel} from '@codemirror/search';
import {serializeTable} from './model.ts';
export type MarkdownCommand='undo'|'redo'|'bold'|'italic'|'strike'|'code'|'bullet'|'ordered'|'task'|'quote'|'codeblock'|'rule'|'link'|'table'|'search'|`heading-${number}`;
const marks:Record<string,[string,string]>={bold:['**','StrongEmphasis'],italic:['*','Emphasis'],strike:['~~','Strikethrough'],code:['`','InlineCode']};
export function formatState(view:EditorView){
  const state=view.state,selected=new Set<string>();for(let n=syntaxTree(state).resolveInner(state.selection.main.from,1);n;n=n.parent!){if(n.from<=state.selection.main.from&&n.to>=state.selection.main.to)selected.add(n.name);}
  const line=state.doc.lineAt(state.selection.main.from).text,heading=/^ {0,3}(#{1,6})\s/.exec(line)?.[1].length??0;
  return {heading,selected,undo:undoDepth(state)>0,redo:redoDepth(state)>0};
}
function wrap(view:EditorView,marker:string,name:string){
 const {state}=view,range=state.selection.main;
 if(state.selection.ranges.length===1)for(let n=syntaxTree(state).resolveInner(range.from,1);n;n=n.parent!){
   if(n.name!==name||n.from>range.from||n.to<range.to)continue;
   if(state.sliceDoc(n.from,n.from+marker.length)!==marker||state.sliceDoc(n.to-marker.length,n.to)!==marker)break;
   const changes=state.changes([{from:n.from,to:n.from+marker.length},{from:n.to-marker.length,to:n.to}]);view.dispatch({changes,selection:state.selection.map(changes),userEvent:'input.format'});return;
 }
 view.dispatch({...state.changeByRange(({from,to})=>{const text=state.sliceDoc(from,to),start=Math.max(0,from-marker.length);
   if(state.sliceDoc(start,from)===marker&&state.sliceDoc(to,to+marker.length)===marker)return {changes:[{from:start,to:from},{from:to,to:to+marker.length}],range:EditorSelection.range(start,start+text.length)};
   return {changes:{from,to,insert:marker+text+marker},range:EditorSelection.range(from+marker.length,to+marker.length)};
 }),userEvent:'input.format'});
}
function prefix(view:EditorView,value:string,pattern:RegExp){
 const lines=new Set<number>(),state=view.state;for(const range of state.selection.ranges)for(let n=state.doc.lineAt(range.from).number,end=state.doc.lineAt(Math.max(range.from,range.to-1)).number;n<=end;n++)lines.add(n);
 const changes=[...lines].map(n=>{const l=state.doc.line(n),indent=/^[ \t]*/.exec(l.text)![0].length,old=pattern.exec(l.text.slice(indent))?.[0]??'';return {from:l.from+indent,to:l.from+indent+old.length,insert:value,old};});
 if(changes.every(c=>c.old===value))changes.forEach(c=>c.insert='');view.dispatch({changes:changes.map(({old,...c})=>c),userEvent:'input.format'});
}
export function runCommand(view:EditorView,id:MarkdownCommand){
 if(view.composing)return false;
 if(id==='search')return openSearchPanel(view);
 if(view.state.readOnly)return false;
 if(id==='undo')return undo(view);if(id==='redo')return redo(view);
 if(marks[id]){wrap(view,...marks[id]);return true;}
 if(id.startsWith('heading-')){const level=Number(id.slice(8));if(!Number.isInteger(level)||level<0||level>6)return false;prefix(view,'#'.repeat(level)+(level?' ':''),/^#{1,6}(?:\s+|$)/);return true;}
 const prefixes:Record<string,string>={bullet:'- ',ordered:'1. ',task:'- [ ] ',quote:'> '};
 if(prefixes[id]){prefix(view,prefixes[id],id==='quote'?/^> ?/:/^(?:[-+*]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/);return true;}
 const s=view.state,r=s.selection.main,selected=s.sliceDoc(r.from,r.to);
 if(id==='link'){const label=selected||'链接文字',href='https://',anchor=r.from+label.length+3;view.dispatch({changes:{from:r.from,to:r.to,insert:'['+label+']('+href+')'},selection:EditorSelection.range(anchor,anchor+href.length),userEvent:'input.format'});return true;}
 const line=s.doc.lineAt(r.to),gap=line.length?'\n\n':'',block=id==='table'?serializeTable([['列一','列二'],['','']]):id==='codeblock'?'```\n'+selected+'\n```':id==='rule'?'---':'';
 if(!block)return false;
 const from=id==='codeblock'?r.from:line.to,to=id==='codeblock'?r.to:line.to;
 view.dispatch({changes:{from,to,insert:(id==='codeblock'?'':gap)+block+'\n'},selection:{anchor:from+(id==='codeblock'?4:gap.length)},scrollIntoView:true,userEvent:'input.format'});return true;
}
