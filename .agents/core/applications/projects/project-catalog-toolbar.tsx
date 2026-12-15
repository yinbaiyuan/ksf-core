import {useLayoutEffect,useState,type RefObject} from 'react';
import {useWindowContext} from '@ksf/sdk/window-context';
import {Button} from '@ksf/sdk/button';
import {Popover} from '@ksf/sdk/popover';
import {SearchField} from '@ksf/sdk/search-field';
import {ToggleGroup} from '@ksf/sdk/toggle-group';
import {Kbd} from '@ksf/sdk/kbd';
import {MotionIcon} from '@ksf/sdk/motion-icon';
import {ProjectCatalogLegend} from './project-catalog-card';
import {ProjectTool,ProjectToolRow} from './project-tools';

const scopes=[{value:'current',label:'当前'},{value:'all',label:'全部'},{value:'archived',label:'已归档'}];
type Props={
 count:number;matchedCount:number;searching:boolean;flagOnly:boolean;busy:boolean;
 scope:string;query:string;searchRef:RefObject<HTMLInputElement|null>;
 onFlagOnly:()=>void;onRefresh:()=>void;onScope:(value:string)=>void;
 onQuery:(value:string)=>void;onResults:()=>void;
};

export function ProjectCatalogToolbar({count,matchedCount,searching,flagOnly,onFlagOnly,busy,onRefresh,
 scope,query,onScope,onQuery,onResults,searchRef}:Props){
 const {commands}=useWindowContext();
 const [shortcut,setShortcut]=useState('');
 useLayoutEffect(()=>{
  if(!commands)return;
  const id='projects.find';
  const command=commands.register({id,label:'搜索项目',shortcut:'Primary+F',allowEditable:true,
   execute:()=>{searchRef.current?.focus();searchRef.current?.select();}});
  setShortcut(commands.describe(id)?.displayShortcut??'');
  return ()=>command.dispose();
 },[commands,searchRef]);
 return <ProjectToolRow mode="catalog">
  <div className="project-catalog-toolbar-title">
   <h1>全部项目</h1>
   <span className="project-catalog-total" aria-live="polite">{searching?`${matchedCount} 个匹配项目`:`${count} 个${flagOnly?'标旗':''}项目`}</span>
  </div>
  <div className="project-main-tools">
   <ProjectTool tool={{id:'flag',label:'标旗',ariaLabel:'只看标旗项目',pressed:flagOnly,onAction:onFlagOnly}}/>
   <ProjectTool tool={{id:'refresh',label:'刷新',busy,onAction:onRefresh}}/>
  </div>
  <div className="project-catalog-filters">
   <ToggleGroup label="项目范围" shape="round" size="medium" options={scopes} value={scope} onValueChange={onScope}/>
   <div className="project-find" role="search" data-empty={!query}>
    <SearchField ref={searchRef} aria-label="搜索项目" placeholder="搜索项目" clearable
     searchPosition="start" searchLabel="聚焦搜索" searchAction={<MotionIcon name="search" size={17}/>}
     onSearch={()=>searchRef.current?.focus()} value={query} onValueChange={onQuery}
     suffix={shortcut&&!query?<Kbd>{shortcut}</Kbd>:undefined}
     onKeyDown={event=>{
      if(event.nativeEvent.isComposing||event.nativeEvent.keyCode===229)return;
      if(event.key==='ArrowDown'){event.preventDefault();onResults();}
      if(event.key==='Escape'&&query){event.preventDefault();event.stopPropagation();onQuery('');}
     }}/>
   </div>
   <Popover trigger="click" placement="bottom-end" label="项目颜色图例" heading="颜色图例" content={<ProjectCatalogLegend/>}>
    <Button className="project-catalog-help" shape="circle" icon={<MotionIcon name="help" size={17}/>} aria-label="查看项目颜色图例" title="颜色图例"/>
   </Popover>
  </div>
 </ProjectToolRow>;
}
