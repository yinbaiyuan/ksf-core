import {discoveryId} from './project-discovery.js';
import {workspaceProjectKey} from './workspace-model.js';

// Stable IDs keep modern project focus through renames and archival.
export function projectFlagKey(project){return discoveryId(project?.id)?`id:${project.id}`:workspaceProjectKey(project);}
export function validProjectFlags(value){return value===undefined||Array.isArray(value)&&value.every(key=>typeof key==='string'&&key.length>0&&key.length<=1024&&!/[\x00-\x1f]/.test(key));}
export function isProjectFlagged(project,flags=[]){return flags.includes(projectFlagKey(project));}
