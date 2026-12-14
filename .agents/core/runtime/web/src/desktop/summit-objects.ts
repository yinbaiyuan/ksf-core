import type {CSSProperties} from 'react';
import {desktopIconGlassIntensity,desktopIconTilt,dockIconGlassIntensity,dockIconTilt,type MaterialSettings} from '../material-settings.ts';
import {HOST_LAUNCHER_ICON_ID} from '../../../src/applications/icon-layers/keys.js';

// The 4 × 5 sheet contains only transparent objects, in row-major order.
// All workbench faces, including app-supplied artwork, share the host finish.
const atlas:readonly string[]=[
  'com.yinbaiyuan.time-management',
  'com.ksf.projects',
  'com.ksf.markdown',
  'com.ksf.knowledge',

  'com.yinbaiyuan.daily-brief',
  'com.yinbaiyuan.daily-meeting',
  'com.yinbaiyuan.yitang-canvas',
  'com.yinbaiyuan.camp-tasks',

  'com.ksf.conversations',
  'com.ksf.abilities',
  'com.ksf.cooperation-center',
  'com.yinbaiyuan.content-timeline',

  'com.ksf.documentation',
  'com.ksf.app-store',
  'com.ksf.ability-store',
  'com.ksf.component-library',

  'com.ksf.git',
  'com.ksf.activity-monitor',
  'com.ksf.terminal',
  HOST_LAUNCHER_ICON_ID,
];

const objects=new Map(atlas.map((id,i)=>[id,{
  slot:i,
  style:{'--object-position':(i%4)*100/3+'% '+Math.floor(i/4)*25+'%'} as CSSProperties,
}]));
export const summitObject=(appId?:string)=>appId?objects.get(appId):undefined;

// Tilt the object within an upright tile. The Dock uses its own finish.
export function objectFinish(settings:MaterialSettings):CSSProperties {
  return {
    '--desktop-art-tilt':desktopIconTilt(settings.desktopIconTilt)+'deg',
    '--dock-art-tilt':dockIconTilt(settings.dockIconTilt)+'deg',
    '--desktop-art-depth':desktopIconGlassIntensity(settings.desktopIconGlassIntensity),
    '--dock-art-depth':dockIconGlassIntensity(settings.dockIconGlassIntensity),
  } as CSSProperties;
}
