import type {ApplicationManifest} from '../../apps/application-model';
import {ApplicationIcon} from '../../apps/application-icon';

/** The shortcut owns input and focus, the workbench owns the face. */
export function LayeredApplicationIcon({appId,manifest}:{appId:string;manifest?:ApplicationManifest}){
 return <span className="desktop-layer-anchor" data-layer-app={appId}>
  <ApplicationIcon appId={appId} manifest={manifest} variant="desktop"/>
 </span>;
}
