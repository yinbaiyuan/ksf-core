import {createRoot,type Root} from 'react-dom/client';
import {StateField,Compartment,EditorState,Transaction,type Extension} from '@codemirror/state';
import {EditorView,Decoration,ViewPlugin,WidgetType,keymap,lineNumbers,drawSelection,highlightActiveLine,panels,type DecorationSet} from '@codemirror/view';
import {history,historyKeymap,defaultKeymap,indentWithTab} from '@codemirror/commands';
import {markdown,markdownLanguage} from '@codemirror/lang-markdown';
import {syntaxTree,syntaxHighlighting,HighlightStyle,defaultHighlightStyle,bracketMatching} from '@codemirror/language';
import {search,searchKeymap,highlightSelectionMatches,searchPanelOpen,closeSearchPanel} from '@codemirror/search';
import {GFM} from '@lezer/markdown';
import {applyRawChanges} from '../apps/document-model';
import {TableWidget} from './table-widget';
import {minimalChange,safeHref,parseTable} from './model';
import {createMarkdownSearchPanel} from './search-panel';

// Keep the parser's token assignments and decorations. The bundled
// highlighting palette has fixed dark inks, including punctuation.
const paperHighlight = HighlightStyle.define(defaultHighlightStyle.specs.map(spec =>
 typeof spec.color === 'string' ? {...spec,color:'light-dark('+spec.color+',color-mix(in srgb,'+spec.color+' 24%,var(--ksf-color-foreground)))'} : spec
));
export type EditorResources={
 uploadImage?:(file:File,options:{signal:AbortSignal})=>Promise<{href:string;alt?:string}>;
 resolveImage?:(href:string,options:{signal:AbortSignal})=>Promise<string|null>;
 openLink?:(href:string)=>void;
};
export type EngineOptions={text:string;documentId:string;nonce?:string;readOnly:boolean;live:boolean;resources?:EditorResources;searchHost?:HTMLElement;onEdit:(text:string)=>void;onUpdate:()=>void;onSave:()=>void;onComposition:(active:boolean)=>void;onExternalConflict?:(incoming:string,current:string)=>void;onPaste:(event:ClipboardEvent,view:EditorView)=>boolean;onDrop:(event:DragEvent,view:EditorView)=>boolean};
class TaskWidget extends WidgetType{
 constructor(readonly checked:boolean,readonly from:number,readonly readOnly:boolean){super();}
 eq(o:TaskWidget){return o.checked===this.checked&&o.from===this.from&&o.readOnly===this.readOnly;}
 toDOM(view:EditorView){const el=document.createElement('input');el.type='checkbox';el.checked=this.checked;el.disabled=this.readOnly;el.setAttribute('aria-label',this.checked?'标记待办未完成':'标记待办完成');el.className='ksf-md-task';el.onchange=()=>{if(!view.state.readOnly&&!view.composing)view.dispatch({changes:{from:this.from,to:this.from+3,insert:el.checked?'[x]':'[ ]'},userEvent:'input.task'});};return el;}
 ignoreEvent(){return true;}
}
class PreviewWidget extends WidgetType{
 private root?:Root;private live=true;
 constructor(readonly text:string,readonly nonce:string|undefined,readonly resources:EditorResources|undefined){super();}
 eq(o:PreviewWidget){return o.text===this.text&&o.nonce===this.nonce&&o.resources===this.resources;}
 toDOM(){const el=document.createElement('div');el.className='ksf-md-rendered-block';el.textContent=this.text;void import('./preview').then(({MarkdownPreview})=>{if(!this.live)return;el.replaceChildren();this.root=createRoot(el);this.root.render(<MarkdownPreview value={this.text} resources={this.resources} nonce={this.nonce}/>);});return el;}
 destroy(){this.live=false;const root=this.root;queueMicrotask(()=>root?.unmount());}
 ignoreEvent(){return true;}
}
function liveExtensions(options:()=>EngineOptions):Extension{
 const blocks=(state:EditorState,from=0,to=state.doc.length)=>{
  const ranges:ReturnType<Decoration['range']>[]=[];
  syntaxTree(state).iterate({from,to,enter(n){
   if(n.name==='Table'){const source=state.sliceDoc(n.from,n.to);if(parseTable(source,n.from))ranges.push(Decoration.replace({widget:new TableWidget(source,n.from,state.readOnly,active=>options().onComposition(active)),block:true}).range(n.from,n.to));return false;}
   if(n.name==='Paragraph'&&/^!\[[^\]]*\]\([^\n]*\)$/.test(state.sliceDoc(n.from,n.to))){const o=options();ranges.push(Decoration.replace({widget:new PreviewWidget(state.sliceDoc(n.from,n.to),o.nonce,o.resources),block:true}).range(n.from,n.to));return false;}
   if(n.name==='FencedCode'&&/^```(?:mermaid|math)\b/.test(state.sliceDoc(n.from,Math.min(n.to,n.from+24)))){const o=options();ranges.push(Decoration.replace({widget:new PreviewWidget(state.sliceDoc(n.from,n.to),o.nonce,o.resources),block:true}).range(n.from,n.to));return false;}
  }});return ranges;
 };
 const blockField=StateField.define<DecorationSet>({create:state=>Decoration.set(blocks(state),true),update:(previous,tr)=>{
  if(!tr.docChanged)return tr.reconfigured||syntaxTree(tr.startState)!==syntaxTree(tr.state)?Decoration.set(blocks(tr.state),true):previous;
  let mapped=previous.map(tr.changes);const shifted:ReturnType<Decoration['range']>[]=[];
  mapped.between(0,tr.newDoc.length,(a,b,value)=>{const widget=value.spec.widget;if(widget instanceof TableWidget&&widget.from!==a)shifted.push(Decoration.replace({widget:new TableWidget(widget.source,a,tr.state.readOnly,widget.onComposition),block:true}).range(a,b));else shifted.push(value.range(a,b));});mapped=Decoration.set(shifted,true);
  let from=tr.newDoc.length,to=0,structural=false;
  tr.changes.iterChanges((a,b,c,d,insert)=>{from=Math.min(from,c);to=Math.max(to,d);if(/[\n`~|]/.test(insert.toString())||/[\n`~|]/.test(tr.startState.sliceDoc(a,b)))structural=true;});
  if(structural)return Decoration.set(blocks(tr.state),true);
  from=tr.newDoc.lineAt(from).from;to=tr.newDoc.lineAt(to).to;
  mapped.between(from,to,(a,b)=>{from=Math.min(from,a);to=Math.max(to,b);});
  // A table-cell edit rebuilds that block, without walking unrelated paragraphs.
  const keep=mapped.update({filterFrom:from,filterTo:to,filter:(a,b)=>b<from||a>to});return keep.update({add:blocks(tr.state,from,to),sort:true});
 },provide:field=>EditorView.decorations.from(field)});
 const inline=ViewPlugin.fromClass(class{
  decorations:DecorationSet;constructor(readonly view:EditorView){this.decorations=this.build();}
  update(update:any){if(update.docChanged||update.selectionSet||update.viewportChanged||syntaxTree(update.startState)!==syntaxTree(update.state)||update.transactions.some((t:any)=>t.reconfigured))this.decorations=this.build();}
  build(){const view=this.view,state=view.state,ranges:ReturnType<Decoration['range']>[]=[],active=state.selection.ranges,touched=(from:number,to:number)=>active.some(s=>s.from<=to&&s.to>=from);
   let front=0;if(/^\uFEFF?---$/.test(state.doc.line(1).text))for(let n=2;n<=state.doc.lines;n++){if(/^---\s*$/.test(state.doc.line(n).text)){front=state.doc.line(n).to;break;}}
   for(const range of view.visibleRanges){if(front)for(let n=state.doc.lineAt(range.from).number;n<=state.doc.lines&&state.doc.line(n).from<=Math.min(front,range.to);n++)ranges.push(Decoration.line({class:'ksf-md-frontmatter'}).range(state.doc.line(n).from));syntaxTree(state).iterate({from:range.from,to:range.to,enter:n=>{
    if(n.name!=='Document'&&n.from<front)return false;
    if(n.name==='Table'||n.name==='FencedCode')return false;
    const line=state.doc.lineAt(n.from);
    if(/^ATXHeading[1-6]$/.test(n.name))ranges.push(Decoration.line({class:'ksf-md-heading ksf-md-h'+n.name.at(-1)}).range(line.from));
    if(['StrongEmphasis','Emphasis','Strikethrough','InlineCode','Link'].includes(n.name))ranges.push(Decoration.mark({class:'ksf-md-'+n.name.toLowerCase()}).range(n.from,n.to));
    if(n.name==='TaskMarker'&&!touched(line.from,line.to))ranges.push(Decoration.replace({widget:new TaskWidget(state.sliceDoc(n.from,n.to).toLowerCase()==='[x]',n.from,state.readOnly)}).range(n.from,n.to));
    if(['HeaderMark','EmphasisMark','CodeMark','QuoteMark','LinkMark','StrikethroughMark','URL'].includes(n.name)){const parent=n.node.parent;if(parent&&!touched(state.doc.lineAt(parent.from).from,state.doc.lineAt(parent.to).to))ranges.push(Decoration.replace({}).range(n.from,n.to));}
   }});}return Decoration.set(ranges,true);
  }
 },{decorations:plugin=>plugin.decorations});
 return [blockField,inline];
}
export function createMarkdownEngine(host:HTMLElement,initial:EngineOptions){
 let options=initial,raw=initial.text,composing=false,queued:{text:string;base:string}|null=null,disposed=false;
 const compose=(active:boolean)=>{composing=active;if(active){options.onComposition(true);return;}queueMicrotask(()=>{if(disposed||composing)return;options.onComposition(false);if(queued!==null){const next=queued;queued=null;if(raw===next.base)engine.setText(next.text);else {options.onExternalConflict?.(next.text,raw);options.onEdit(raw);}}});};
 const liveOptions=()=>({...options,onComposition:compose});
 const display=new Compartment(),permission=new Compartment();
 const anchors=new Map<string,{pos:number;valid:boolean}>();
 const view=new EditorView({parent:host,state:EditorState.create({doc:raw.replace(/\r\n?/g,'\n'),extensions:[
  ...(initial.nonce?[EditorView.cspNonce.of(initial.nonce)]:[]),search({top:true,createPanel:createMarkdownSearchPanel}),...(initial.searchHost?[panels({topContainer:initial.searchHost})]:[]),EditorState.phrases.of({'Find':'查找','Replace':'替换','next':'下一处','previous':'上一处','all':'选中全部','match case':'区分大小写','regexp':'正则表达式','by word':'全词匹配','replace':'替换此处','replace all':'全部替换','close':'关闭查找','current match':'当前匹配','on line':'所在行'}),EditorView.lineWrapping,EditorState.allowMultipleSelections.of(true),history(),drawSelection(),bracketMatching(),syntaxHighlighting(paperHighlight),highlightSelectionMatches(),markdown({base:markdownLanguage,extensions:GFM}),
  permission.of([EditorState.readOnly.of(initial.readOnly),EditorView.editable.of(!initial.readOnly)]),display.of(initial.live?liveExtensions(liveOptions):[lineNumbers(),highlightActiveLine()]),
  keymap.of([{key:'Mod-s',run:()=>{if(!composing)options.onSave();return true;}},...defaultKeymap,...historyKeymap,...searchKeymap,indentWithTab]),
  EditorView.updateListener.of(update=>{
   if(update.docChanged){
    for(const anchor of anchors.values()){update.changes.iterChangedRanges((from,to)=>{if(from<anchor.pos&&to>anchor.pos)anchor.valid=false;});anchor.pos=update.changes.mapPos(anchor.pos,1);}
    if(!update.transactions.every(t=>t.annotation(Transaction.addToHistory)===false)){
     const changes:{from:number;to:number;insert:string}[]=[];update.changes.iterChanges((from,to,_a,_b,text)=>changes.push({from,to,insert:text.toString()}));raw=applyRawChanges(raw,changes);options.onEdit(raw);
    }
   }options.onUpdate();
  }),
  EditorView.domEventHandlers({compositionstart:()=>{compose(true);return false;},compositionend:()=>{compose(false);return false;},paste:(event,v)=>!v.state.readOnly&&!composing&&options.onPaste(event,v),drop:(event,v)=>!v.state.readOnly&&!composing&&options.onDrop(event,v),click:(event,v)=>{
   if(!event.metaKey&&!event.ctrlKey)return false;const at=v.posAtCoords({x:event.clientX,y:event.clientY});if(at===null)return false;let node=syntaxTree(v.state).resolveInner(at,1);for(;node;node=node.parent!){if(node.name!=='Link')continue;const match=/\]\((?:<([^>]+)>|([^\s)]+))/.exec(v.state.sliceDoc(node.from,node.to));const href=match?.[1]??match?.[2];if(href&&safeHref(href))options.resources?.openLink?.(href);return true;}return false;
  }}),
 ]})});
 const engine={view,anchors,get searchOpen(){return searchPanelOpen(view.state);},closeSearch(){closeSearchPanel(view);},get composing(){return composing||view.composing;},get text(){return raw;},
  configure(next:EngineOptions){const changed=next.live!==options.live||next.readOnly!==options.readOnly||next.resources!==options.resources;options=next;if(changed)view.dispatch({effects:[display.reconfigure(next.live?liveExtensions(liveOptions):[lineNumbers(),highlightActiveLine()]),permission.reconfigure([EditorState.readOnly.of(next.readOnly),EditorView.editable.of(!next.readOnly)])]});},
  setText(value:string){if(value===raw)return;if(composing||view.composing){queued={text:value,base:queued?.base??raw};return;}const before=view.state.doc.toString(),next=value.replace(/\r\n?/g,'\n');raw=value;if(before!==next)view.dispatch({changes:minimalChange(before,next),annotations:Transaction.addToHistory.of(false)});},
  destroy(){disposed=true;anchors.clear();view.destroy();},
 };return engine;
}
export type MarkdownEngine=ReturnType<typeof createMarkdownEngine>;
