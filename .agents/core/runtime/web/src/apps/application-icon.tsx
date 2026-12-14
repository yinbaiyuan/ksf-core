import {IconArtwork} from '../desktop/icon-artwork';
import {resolveMotion} from '../desktop/icon-motion';
import legacy from '../desktop/legacy-icon-motion.json';
import {iconLayerCatalog,workbenchForeground} from '../desktop/icon-layer-catalog';
import {summitObject} from '../desktop/summit-objects';
import {useMemo,useState,useSyncExternalStore} from 'react';
import {Activity,Handshake,BookOpen,BookMarked,Disc3,GitBranch,Grid2X2,LibraryBig,MessagesSquare,Package,Puzzle,Terminal} from 'lucide-react';
import type {ApplicationManifest,StoreApplication,StoreCatalog,ApplicationSnapshot} from './application-model';
import {request} from './client';
import {applicationIconModel,createIconCatalog} from './application-icon-model';
import {AppStoreIcon} from './app-store-icon';
import {AbilityStoreIcon} from './ability-store-icon';
import {applicationEmblems} from './application-emblems';
import './application-icon.css';
export const applicationIcons=createIconCatalog(async()=>{const installed=await request<ApplicationSnapshot>('/api/apps/installed');return {apps:[],errors:[],applications:installed.installed.map(a=>({appId:a.id,display:{manifest:a.active.manifest,source:a.active.source,listing:a.active.listing??a.local?.listing},candidate:null,latestPublishedVersion:null,unavailableReason:null}))} as StoreCatalog;});
const glyphs:Record<string,typeof Package>={assistant:Handshake,handshake:Handshake,activity:Activity,documents:BookOpen,manual:BookMarked,knowledge:LibraryBig,abilities:Puzzle,'ability-store':AbilityStoreIcon,git:GitBranch,projects:Grid2X2,conversations:MessagesSquare,flywheel:Disc3,terminal:Terminal,store:AppStoreIcon};
// Installed apps can supply a single transparent image. Prefer a managed
// cutout, then the original image, then a readable glyph on the same face.
function PackagedObject({appId,model,motion}:{appId:string;motion:ReturnType<typeof resolveMotion>;model:ReturnType<typeof applicationIconModel>}){
  useSyncExternalStore(iconLayerCatalog.subscribe,iconLayerCatalog.snapshot);
  const layer=iconLayerCatalog.get(appId);
  const original=iconLayerCatalog.original(appId);
  const url=original?applicationIconModel(appId,undefined,original).imageURL:model.imageURL;
  const thumbnail=url?.startsWith('/api/apps/media?')?url+'&thumb=144':url;
  const foreground=workbenchForeground(layer);
  const [failedLayer,setFailedLayer]=useState<string|null>(null);
  const [failedImage,setFailedImage]=useState<string|null>(null);
  const source=foreground&&foreground!==failedLayer?foreground:thumbnail;
  if(!layer?.invalid&&source&&source!==failedImage){
    const image=<img key={source} className={motion?"icon-image":"summit-object"} draggable={false} decoding="async" fetchPriority="low"
      src={source} alt="" onError={()=>source===foreground?setFailedLayer(source):setFailedImage(source)}/>;
    return motion?<IconArtwork motion={motion}>{image}</IconArtwork>:image;
  }
  const Glyph=layer?.invalid?Package:glyphs[model.key]??Package;
  const fallback=<span className={motion?"icon-image summit-glyph":"summit-object summit-glyph"}><Glyph size={32} strokeWidth={1.7}/></span>;
  return motion?<IconArtwork motion={motion}>{fallback}</IconArtwork>:fallback;
}

export function ApplicationIcon({appId,manifest,app,variant='store'}:{appId:string;manifest?:Pick<ApplicationManifest,'icon'|'iconMotion'>;app?:StoreApplication;variant?:'dock'|'store'|'detail'|'desktop'|'status'}){
  useSyncExternalStore(applicationIcons.subscribe,applicationIcons.snapshot);
  const model=applicationIconModel(appId,manifest,app??applicationIcons.get(appId));
  const [failed,setFailed]=useState<string|null>(null);
  const motion=useMemo(()=>resolveMotion(manifest?.iconMotion,(legacy as Record<string,unknown>)[appId]),[appId,manifest?.iconMotion]);
  if(variant==='desktop'||variant==='dock'||variant==='status'){
    const object=motion?.artwork==='package'?undefined:summitObject(appId);
    const sprite=<span className={motion?'icon-image summit-sprite':'summit-object summit-sprite'}/>;
    const face=variant==='dock'?'app-icon':variant==='desktop'?'desktop-app-icon':'status-app-icon';
    return <span aria-hidden="true" data-app-icon={appId} data-icon={model.key} data-workbench-object={object?.slot??'package'}
      style={object?.style} className={`application-icon ${face}`}>
      {object?(motion?<IconArtwork motion={motion}>{sprite}</IconArtwork>:sprite):<PackagedObject appId={appId} model={model} motion={motion}/>}
    </span>;
  }
  const Glyph=glyphs[model.key]??Package,Emblem=applicationEmblems[model.key];
  return <span aria-hidden="true" data-app-icon={appId} data-icon={model.key} className={`application-icon store-app-icon ${variant==='detail'?'is-large':''}`}>
    {model.imageURL&&failed!==model.imageURL?<img decoding="async" src={model.imageURL} alt="" loading="lazy" onError={()=>setFailed(model.imageURL)}/>:Emblem?<Emblem/>:<Glyph size={32} strokeWidth={1.6}/>}
  </span>;
}
