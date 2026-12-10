import {useLayoutEffect,useRef,type Ref} from 'react';
import {useApplicationSDK} from '@ksf/sdk/react';
import {bindTheme} from '@ksf/sdk/theme';
import {Button} from '@ksf/sdk/button';
import {Popover} from '@ksf/sdk/popover';
import {SearchField} from '@ksf/sdk/search-field';
import {Tabs} from '@ksf/sdk/tabs';
import {CircleHelp,Flag} from 'lucide-react';
import {ProjectCatalogLegend} from './project-catalog-card';

export function ProjectCatalogToolbar({count,matchedCount,searching,flagOnly,onFlagOnly,scope,query,onScope,onQuery,searchRef,panelId,tabPrefix}:{count:number;matchedCount:number;searching:boolean;flagOnly:boolean;onFlagOnly:()=>void;scope:string;query:string;onScope:(value:string)=>void;onQuery:(value:string)=>void;searchRef:Ref<HTMLInputElement>;panelId:string;tabPrefix:string}){
 const sdk=useApplicationSDK(),root=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>root.current?bindTheme(root.current,sdk):undefined,[sdk]);
 return <div ref={root} className="project-catalog-toolbar">
  <div className="project-catalog-toolbar-title"><h1>全部项目</h1><span className="project-catalog-total" aria-live="polite">{searching?`${matchedCount} 个匹配项目`:`${count} 个${flagOnly?'标旗':''}项目`}</span></div>
  <div className="project-catalog-toolbar-controls"><Button className="project-catalog-focus-filter" variant="text" size="small" icon={<Flag size={14} fill={flagOnly?'currentColor':'none'}/>} aria-label="只看标旗项目" title="只看标旗项目" aria-pressed={flagOnly} onClick={onFlagOnly}><span className="project-catalog-focus-label">标旗</span></Button>
   <div className="project-catalog-toolbar-scope"><Tabs className="project-catalog-scope-tabs" label="项目范围" size="small" value={scope} onValueChange={onScope} items={[{id:'current',label:'当前'},{id:'all',label:'全部'},{id:'archived',label:'已归档'}].map(item=>({...item,tabId:`${tabPrefix}-${item.id}`,panelId}))}/></div>
   <div className="project-catalog-toolbar-search"><SearchField ref={searchRef} aria-label="搜索项目" placeholder="搜索项目" size="small" value={query} onValueChange={onQuery}/></div>
  </div>
  <Popover trigger="click" placement="bottom-end" label="项目颜色图例" heading="颜色图例" content={<ProjectCatalogLegend/>}>
   <Button className="project-catalog-help" variant="text" size="small" icon={<CircleHelp size={16}/>} aria-label="查看项目颜色图例" title="颜色图例"/>
  </Popover>
 </div>;
}
