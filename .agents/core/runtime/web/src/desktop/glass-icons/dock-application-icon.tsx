import {AppGrid} from '../dock-system-icons';
import {HOST_LAUNCHER_ICON_ID} from '../../../../src/applications/icon-layers/keys.js';
import {ApplicationIcon} from '../../apps/application-icon';
import type {ApplicationManifest} from '../../apps/application-model';

/** Only Dock artwork participates; the button keeps its menu, focus and drag target. */
export function DockApplicationIcon({appId,manifest}:{appId:string;manifest?:ApplicationManifest}){
 return <span className="desktop-layer-anchor dock-layer-anchor" data-layer-app={appId}>
  <ApplicationIcon appId={appId} manifest={manifest} variant="dock"/>
 </span>;
}

export function DockLauncherIcon(){
 return <span className="desktop-layer-anchor dock-layer-anchor launcher-icon" data-layer-app={HOST_LAUNCHER_ICON_ID}>
  <span aria-hidden="true" className="application-icon app-icon" data-icon="launcher" data-app-icon={HOST_LAUNCHER_ICON_ID} data-workbench-object="launcher">
   <AppGrid/>
  </span>
 </span>;
}
