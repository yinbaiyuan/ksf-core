import {closeSearchPanel,findNext,findPrevious,getSearchQuery,replaceAll,replaceNext,selectMatches,SearchQuery,setSearchQuery} from '@codemirror/search';
import {runScopeHandlers,type EditorView,type Panel,type ViewUpdate} from '@codemirror/view';

/** Search state stays in CodeMirror; this panel only presents and operates it. */
export function createMarkdownSearchPanel(view:EditorView):Panel {
 const doc=view.dom.ownerDocument;
 const el=<K extends keyof HTMLElementTagNameMap>(tag:K,className='')=>{const node=doc.createElement(tag);node.className=className;return node;};
 const dom=el('div','ksf-md-search-panel');dom.setAttribute('role','search');dom.setAttribute('aria-label','文档查找与替换');
 const top=el('div','ksf-md-search-row'),options=el('div','ksf-md-search-options'),replacement=el('div','ksf-md-replace-row');
 const field=(name:string,label:string)=>{const input=el('input','ksf-md-search-input');input.type='text';input.name=name;input.placeholder=label;input.setAttribute('aria-label',label);input.autocomplete='off';input.spellcheck=false;return input;};
 const searchField=field('search','查找'),replaceField=field('replace','替换');searchField.setAttribute('main-field','true');
 let composing=false,expanded=!!getSearchQuery(view.state).replace,disposed=false;
 const status=el('div','ksf-md-search-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.hidden=true;
 const button=(label:string,action:()=>void,className='')=>{const node=el('button','ksf-md-search-button '+className);node.type='button';node.setAttribute('aria-label',label);node.title=label;node.textContent=label;node.onclick=()=>{if(!composing&&!view.composing)action();};return node;};
 const iconButton=(label:string,paths:string[],action:()=>void)=>{const node=button(label,action,'ksf-md-search-icon');node.textContent='';const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','16');svg.setAttribute('height','16');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.8');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');for(const d of paths){const path=doc.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',d);svg.append(path);}node.append(svg);return node;};
 const clearStatus=()=>{status.textContent='';status.hidden=true;};
 const navigate=(previous=false)=>{commit();if(!getSearchQuery(view.state).valid)return;const found=(previous?findPrevious:findNext)(view);status.textContent=found?'':'未找到匹配';status.hidden=found;};
 const previous=iconButton('上一处',['m18 15-6-6-6 6'],()=>navigate(true));
 const next=iconButton('下一处',['m6 9 6 6 6-6'],()=>navigate());
 const close=iconButton('关闭查找',['m18 6-12 12','m6 6 12 12'],()=>closeSearchPanel(view));
 top.append(searchField,previous,next,close);
 type Option='caseSensitive'|'wholeWord'|'regexp';
 const toggles=(['caseSensitive','wholeWord','regexp'] as Option[]).map(key=>{const label={caseSensitive:'区分大小写',wholeWord:'全词匹配',regexp:'正则表达式'}[key];const node=button(label,()=>{const query=getSearchQuery(view.state);view.dispatch({effects:setSearchQuery.of(new SearchQuery({...query,[key]:!query[key]}))});});node.textContent={caseSensitive:'区分大小写',wholeWord:'全词',regexp:'正则'}[key];return {key,node};});
 const select=button('选中全部匹配',()=>{commit();if(!selectMatches(view)){status.textContent='未选中匹配，请调整查找条件';status.hidden=false;}});select.textContent='全选';
 const expand=button('展开替换',()=>{expanded=!expanded;refresh();if(expanded)replaceField.focus();},'ksf-md-replace-toggle');
 options.append(...toggles.map(t=>t.node),select,expand);
 const one=button('替换此处',()=>{commit();if(!view.state.readOnly)replaceNext(view);});
 const all=button('全部替换',()=>{commit();if(!view.state.readOnly)replaceAll(view);});
 replacement.append(replaceField,one,all);dom.append(top,options,replacement,status);
 function commit(){if(composing||disposed)return;const query=getSearchQuery(view.state),nextQuery=new SearchQuery({...query,search:searchField.value,replace:replaceField.value});if(!nextQuery.eq(query))view.dispatch({effects:setSearchQuery.of(nextQuery)});}
 function refresh(){const query=getSearchQuery(view.state);if(!composing){if(searchField.value!==query.search)searchField.value=query.search;if(replaceField.value!==query.replace)replaceField.value=query.replace;}
  for(const {key,node} of toggles){node.setAttribute('aria-pressed',String(query[key]));node.disabled=composing;}
  const invalid=!!query.search&&!query.valid;searchField.setAttribute('aria-invalid',String(invalid));
  previous.disabled=next.disabled=select.disabled=!query.valid||composing;
  one.disabled=all.disabled=!query.valid||view.state.readOnly||composing;
  expand.hidden=view.state.readOnly;expand.disabled=composing;expand.setAttribute('aria-expanded',String(expanded));expand.setAttribute('aria-label',expanded?'收起替换':'展开替换');expand.textContent=expanded?'收起替换':'替换';
  replacement.hidden=!expanded||view.state.readOnly;
  if(invalid){status.textContent='正则表达式无效';status.hidden=false;}else if(status.textContent==='正则表达式无效')clearStatus();
 }
 for(const input of [searchField,replaceField]){input.oninput=()=>{if(!composing){clearStatus();commit();}};input.onchange=commit;input.addEventListener('compositionstart',()=>{composing=true;refresh();});input.addEventListener('compositionend',()=>{composing=false;clearStatus();commit();refresh();});}
 dom.onkeydown=event=>{if(event.isComposing||event.keyCode===229||composing)return;
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeSearchPanel(view);return;}
  if(event.key==='Enter'&&(event.target===searchField||event.target===replaceField)){event.preventDefault();event.stopPropagation();if(event.target===searchField)navigate(event.shiftKey);else if(!view.state.readOnly){commit();replaceNext(view);}return;}
  if(runScopeHandlers(view,event,'search-panel')){event.preventDefault();event.stopPropagation();}
 };
 refresh();
 return {dom,top:true,mount(){searchField.focus({preventScroll:true});searchField.select();dom.scrollIntoView({block:'nearest'});},update(update:ViewUpdate){if(update.docChanged||update.transactions.some(tr=>tr.effects.some(effect=>effect.is(setSearchQuery))))clearStatus();refresh();},destroy(){disposed=true;}};
}
