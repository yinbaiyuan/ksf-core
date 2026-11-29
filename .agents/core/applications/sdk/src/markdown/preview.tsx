import {Component,createContext,memo,useContext,useEffect,useMemo,useRef,useState,type ReactNode, type RefObject} from 'react';
import ReactMarkdown,{type Components} from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize,{defaultSchema} from 'rehype-sanitize';
import {safeHref,outline} from './model';
import type {EditorResources} from './engine';
const schema={...defaultSchema,attributes:{...defaultSchema.attributes,code:[...(defaultSchema.attributes?.code??[]),['className',/^language-./,'math-inline','math-display']]}};

function Image({href='',alt='',resources}:{href?:string;alt?:string;resources?:EditorResources}){
 const [url,setURL]=useState<{href:string;url:string|null}|null>(null);
 useEffect(()=>{setURL(null);if(!resources?.resolveImage||!safeHref(href))return;const controller=new AbortController();void resources.resolveImage(href,{signal:controller.signal}).then(value=>{if(!controller.signal.aborted)setURL({href,url:value&&/^(?:blob:|https?:\/\/|\/)/.test(value)?value:null});},()=>{if(!controller.signal.aborted)setURL({href,url:null});});return()=>controller.abort();},[href,resources]);
 return url?.href===href&&url.url?<img src={url.url} alt={alt} loading="lazy"/>:<span className="ksf-md-image-placeholder">{alt||'图片'}{safeHref(href)&&/^https?:\/\//i.test(href)?<a href={href} target="_blank" rel="noopener noreferrer">打开外部图片</a>:<span> · 图片暂不可用</span>}</span>;
}
function SpecialBlock({code,language,nonce}:{code:string;language:string;nonce?:string}){
 const host=useRef<HTMLDivElement>(null),[error,setError]=useState('');
 useEffect(()=>{let live=true;const owned:HTMLElement[]=[];void(async()=>{try{
  if(language==='mermaid'){
   const {validateDiagramInput}=await import('../apps/diagram-input');validateDiagramInput(code);
   const [{default:mermaid},{default:purify}]=await Promise.all([import('mermaid'),import('dompurify')]);
   if(!live||!host.current)return;const css=getComputedStyle(host.current);mermaid.initialize({startOnLoad:false,securityLevel:'strict',suppressErrorRendering:true,maxTextSize:50000,maxEdges:500,htmlLabels:false,flowchart:{htmlLabels:false},theme:'base',themeVariables:{primaryColor:css.getPropertyValue('--ksf-color-surface'),primaryTextColor:css.getPropertyValue('--ksf-color-foreground'),fontFamily:css.fontFamily},secure:['securityLevel','startOnLoad','maxTextSize','maxEdges','htmlLabels','flowchart','themeCSS','themeVariables','theme','fontFamily']});
   const stage=document.createElement('div');stage.hidden=true;if(nonce)stage.setAttribute('data-ksf-style-nonce',nonce);host.current.append(stage);owned.push(stage);
   const result=await mermaid.render('ksf-md-diagram-'+crypto.randomUUID(),code,stage) as {svg:string;svgElement?:SVGSVGElement;styleRules?:string};
   let svg=result.svgElement;if(!svg){const doc=new DOMParser().parseFromString(purify.sanitize(result.svg,{USE_PROFILES:{svg:true,svgFilters:true},FORBID_TAGS:['foreignObject','script','a','image','feImage']}),'image/svg+xml');svg=doc.documentElement as unknown as SVGSVGElement;}
   purify.sanitize(svg,{IN_PLACE:true,USE_PROFILES:{svg:true,svgFilters:true},FORBID_TAGS:['foreignObject','script','a','image','feImage']});
   const {diagramDeclarations,diagramRules}=await import('../apps/diagram-style');for(const node of svg.querySelectorAll<SVGElement>('[style]'))node.style.cssText=diagramDeclarations(node.style.cssText);
   if(result.styleRules){const style=document.createElementNS('http://www.w3.org/2000/svg','style');if(nonce)style.setAttribute('nonce',nonce);style.textContent=diagramRules(result.styleRules);svg.prepend(style);}
   if(live&&host.current){host.current.replaceChildren(svg);setError('');}
  }else{
   const {default:katex}=await import('katex');await import('katex/dist/katex.min.css');if(live&&host.current){host.current.innerHTML=katex.renderToString(code,{displayMode:language==='math',trust:false,throwOnError:false,maxExpand:1000,strict:false});setError('');}
  }
 }catch(e){if(live)setError(e instanceof Error?e.message:String(e));}finally{owned.forEach(node=>node.remove());}})();return()=>{live=false;};},[code,language,nonce]);
 return error?<span className="ksf-md-preview-error" role="status">预览不可用：{error}<code>{code}</code></span>:<span ref={host} className="ksf-md-special" aria-label={language==='mermaid'?'Mermaid图表':'数学公式'}/>;
}
type PreviewContextValue={resources?:EditorResources;nonce?:string;root:RefObject<HTMLDivElement|null>;headings:ReturnType<typeof outline>;lineOffset:number};
const PreviewContext=createContext<PreviewContextValue>(null!);
function Heading({level,node,children}:{level:number;node?:any;children?:ReactNode}){const {headings,lineOffset}=useContext(PreviewContext),key=headings.find(h=>h.line===(node?.position?.start?.line??0)+lineOffset)?.key,Tag=('h'+level) as 'h1';return <Tag data-md-heading={key}>{children}</Tag>;}
// Renderer identities stay stable while a parent refreshes resource/save state.
const renderers:Components={
 a:function PreviewLink({href='',children}){const {resources,root}=useContext(PreviewContext);return /^https?:\/\//i.test(href)?<a href={href} target="_blank" rel="noopener noreferrer">{children}</a>:href.startsWith('#')||resources?.openLink?<a href={href} onClick={e=>{e.preventDefault();if(href.startsWith('#')){let key=href.slice(1);try{key=decodeURIComponent(key);}catch{}root.current?.querySelector('[data-md-heading="'+CSS.escape(key)+'"]')?.scrollIntoView({block:'start'});}else if(safeHref(href))resources?.openLink?.(href);}}>{children}</a>:<span>{children}</span>;},
 img:function PreviewImage({src,alt}){const {resources}=useContext(PreviewContext);return <Image href={typeof src==='string'?src:''} alt={alt} resources={resources}/>;},
 table:({children})=><div className="ksf-md-table-scroll"><table>{children}</table></div>,
 code:function PreviewCode({className,children}){const {nonce}=useContext(PreviewContext),language=className?.match(/language-(\w+)/)?.[1];return language==='mermaid'||language==='math'?<SpecialBlock code={String(children).trimEnd()} language={className?.includes('math-inline')?'inline-math':language} nonce={nonce}/>:<code className={className}>{children}</code>;},
 h1:props=><Heading {...props} level={1}/>,h2:props=><Heading {...props} level={2}/>,h3:props=><Heading {...props} level={3}/>,h4:props=><Heading {...props} level={4}/>,h5:props=><Heading {...props} level={5}/>,h6:props=><Heading {...props} level={6}/>,
};
function PreviewBody({value,resources,nonce}:{value:string;resources?:EditorResources;nonce?:string}){
 const [math,setMath]=useState<any>(null);useEffect(()=>{if(!value.includes('$'))return;let live=true;void import('remark-math').then(m=>{if(live)setMath(()=>m.default);});return()=>{live=false;};},[value.includes('$')]);
 const document=useMemo(()=>{const front=value.match(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/)?.[0]??'';return {headings:outline(value),body:value.slice(front.length),lineOffset:(front.match(/\n/g)??[]).length};},[value]);
 const root=useRef<HTMLDivElement>(null),context=useMemo(()=>({resources,nonce,root,headings:document.headings,lineOffset:document.lineOffset}),[resources,nonce,document]);
 return <PreviewContext.Provider value={context}><div ref={root} className="ksf-md-preview"><ReactMarkdown remarkPlugins={math?[remarkGfm,math]:[remarkGfm]} rehypePlugins={[[rehypeSanitize,schema]]} skipHtml urlTransform={href=>safeHref(href)?href:''} components={renderers}>{document.body}</ReactMarkdown></div></PreviewContext.Provider>;
}
class PreviewBoundary extends Component<{value:string;children:ReactNode},{value:string;error:string}>{
 state={value:this.props.value,error:''};
 static getDerivedStateFromProps(props:{value:string},state:{value:string;error:string}){return props.value===state.value?null:{value:props.value,error:''};}
 static getDerivedStateFromError(error:unknown){return {error:error instanceof Error?error.message:String(error)};}
 render(){return this.state.error?<div className="ksf-md-preview-error" role="status"><strong>预览失败，Markdown 原文保留</strong><p>{this.state.error}</p><pre>{this.props.value}</pre></div>:this.props.children;}
}
export const MarkdownPreview=memo(function MarkdownPreview(props:{value:string;resources?:EditorResources;nonce?:string}){return <PreviewBoundary value={props.value}><PreviewBody {...props}/></PreviewBoundary>;});
