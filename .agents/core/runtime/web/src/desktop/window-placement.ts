import type { Bounds } from '../desktop-model.ts';
import type { Edge } from './workspace-model.ts';

type Mode = 'normal' | Edge;
type Placement = {normal: Bounds; mode: Mode; ratio?: number};
type StorageAccess = Pick<Storage, 'getItem' | 'setItem'>;

function decode(text: string): Placement | undefined {
  const value = JSON.parse(text);
  const rect = value?.normal;
  if (!rect || !['normal','max','left','right'].includes(value.mode)) return;
  const {x,y,width,height} = rect;
  if (![x,y,width,height].every(n => Number.isFinite(n) && n >= 0 && n <= 32768) || !width || !height) return;
  const result: Placement = {normal:{x,y,width,height}, mode:value.mode};
  if (Number.isFinite(value.ratio) && value.ratio > 0 && value.ratio < 1) result.ratio = value.ratio;
  return result;
}

// Window geometry belongs to this display. Never sync it over another device's
// desktop or write document URLs, window ids or drafts to browser storage.
export function windowPlacements(storage: () => StorageAccess = () => localStorage) {
  const unsaved = new Map<string, Placement>();
  const key = (instance: string, app: string) => 'ksf.window.v1:' + instance + ':' + app;
  return {
    read(instance: string | undefined, app: string): Placement | undefined {
      if (!instance) return;
      const id = key(instance,app);
      if (unsaved.has(id)) return unsaved.get(id);
      try {
        const text = storage().getItem(id);
        if (text) return decode(text);
      } catch { /* Missing access or damaged record. Use the app defaults. */ }
    },
    remember(instance: string | undefined, window: Placement & {appId: string}, ratio: number) {
      if (!instance) return;
      const {appId,normal,mode} = window;
      const id = key(instance,appId);
      const value: Placement = {normal,mode};
      if (mode === 'left' || mode === 'right') value.ratio = ratio;
      try {
        storage().setItem(id, JSON.stringify(value));
        unsaved.delete(id);
      } catch { unsaved.set(id,value); }
    }
  };
}

export const placements = windowPlacements();

export function openingPlacement(saved: Placement | undefined, defaults: Bounds, deep: boolean,
  open: readonly {mode: Mode; minimized: boolean; appId: string}[], appId: string) {
  const tiled = open.some(w => !w.minimized && (w.mode === 'left' || w.mode === 'right'));
  const mode = saved?.mode ?? (deep ? 'max' : 'normal');
  const base = saved?.normal ?? defaults;
  const count = saved ? open.filter(w => w.appId === appId).length : open.length;
  const offset = count % 5 * 24;
  const normal = {...base, x:base.x + offset, y:base.y + offset};
  // The live divider belongs to both panes. Reopening one cannot resize its neighbour.
  const ratio = !tiled && (mode === 'left' || mode === 'right') ? saved?.ratio : undefined;
  return {normal, mode, ratio};
}
