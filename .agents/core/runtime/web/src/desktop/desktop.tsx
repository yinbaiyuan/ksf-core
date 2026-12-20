import {WorkController,ordinary} from './work-controller';
import {shared,homeOf,pairSize,browserSeed} from './work-records';
import {WorkspaceBar,MoveWindow,WindowPicker} from './workspace-controls';
import {selectWallpaperDesk} from '../components/wallpaper';
import {objectFinish} from './summit-objects';
import {installIconHover} from './icon-hover';
import {preparePreferenceReload} from './settings-preference-reload';
import {DesktopDiagnostics} from './settings-diagnostics';
import {WindowDetail} from './task-catalog';
import {CardLibrary} from './card-library';
import {SettingsDialog} from './settings-dialog';
import {Button as SettingsButton} from '@ksf/sdk/button';
import {installWindowToolbarHints} from '../../../../applications/sdk/src/window-toolbar-hints';
import {windowGeometry} from '../window-geometry';
import {UIProvider} from '../internal-ui/provider';
import {DesktopBackdrop,DesktopArea,TopBar,Taskbar,WindowFrame} from '../internal-ui/desktop';
import {DesktopCard} from './desktop-card';
import {DesktopCardEffects} from './card-effects';
import {iconGlassRadius} from './glass-icons/shape';
import './glass-icons/desktop-glass-layer.css';
import {frontendClient} from '../ui-runtime/client';
import {FrontendRuntimeNotice} from '../ui-runtime/notice';
import {SessionCloseChoices} from '../ui-runtime/session-close-choice';
import {documentRecovery} from '../ui-runtime/document';
import {getUIRuntime} from '../internal-ui/runtime';
import {parseDocumentWindowSet} from '../../../../applications/sdk/src/shared/document-session.js';
import {ApplicationMenubar,createWindowMenus,type WindowMenus} from './application-menu';
import {desktopPreferences,appearancePreferences,useInstancePreferences,preferenceStatus} from '../instance-preferences';
import { Suspense, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import {windowClose} from '../window-close';
import {overlays} from '../overlay-coordinator';
import {windowCommands,commands as commandRegistry} from '../command-runtime';
import { appFromSearch, appSearch, applicationClosers, resourceKey, windowTitle, type OpenApp } from '../apps/app-services';
import { Rnd } from 'react-rnd';
import { noCompactor, type Layout } from 'react-grid-layout';
import { CardGrid } from './card-grid';
import { applyGridPositions } from './grid-interaction';
import { ArrowLeft, ArrowRight, Check, Columns2, LayoutGrid, Maximize2, Minus, Monitor, Move, Plus, X } from 'lucide-react';
import { apps, widgets, useApplications, appDefinition, refreshApplications, widgetDefinition, applicationsReady, applicationShortcuts, type AppDefinition } from './registry';
import {BackgroundApps,useBackgroundApps} from './background-apps';
import {windowApplicationIds} from './background-apps-model';
import {ApplicationShortcut} from './application-shortcut';
import {ApplicationLauncher} from './application-launcher';
import { DockApp,DockWindowList } from './dock-app';
import {useDockSort} from './dock-sort';
import {AnimatePresence} from 'motion/react';
import {DockIconSlot,DockDivider} from './dock-motion';
import {DockSizeSettings} from './dock-size';
import {DockLauncherButton,DockHints,DockDesktopButton} from './dock-tooltip';
import {DockApplicationIcon,DockLauncherIcon} from './glass-icons/dock-application-icon';
import {PairingNotifications} from './pairing-notifications';
import { SystemMenu } from './system-menu';
import {DesktopContext,DropTargets,LocalGuides,targetAt,useDesktopMoves,type Landing} from './desktop-moves';
import {SnapAssistant,type Arrangement,type SnapChoice} from './snap-assistant';
import {gridDividers,reflowTiles} from './snap-dividers';
import {SnapDividers} from './snap-divider';
import {availableLayouts,cellBounds,type SnapTarget} from './snap-layout';
import {SplitHandle,useDockEdge,useSnapPreview,usePullWindow,titlebarControls} from './window-layout';
import {placements,openingPlacement} from './window-placement';
import {desktopWindows,frameBounds,recoverWindowGroups} from './workspace-model';
import {pressKey,landTile} from './summit-motion';
import {summitMaterial} from './summit-material';
import { SummitBar } from './summit-bar';
import { ClockCard } from './clock-card';
import { arrangeDesktop, cardGeometry, desktopMetrics, isClock, toggleClock, type Preset } from './summit-model';
import { DesktopNameDialog, GroupManager } from './group-manager';
import { SettingsWindow, type SettingsTab } from './settings-window';
import { ExternalApplication } from '../apps/external-application';
import { randomId } from '../random-id';
import { appendWidget, reconcileApplicationShortcuts, fitWidgetLayout, adjustWidgetLayout, currentGroup, defaultDesktop, dockIconSize, dockApplicationIds, setDockPinned, reorderDockPins, fitBounds, isDeepLink, patchSearch, readDesktop, sameLayout, settleWidgetDrop, saveDesktop, withGroupLayout, type Bounds, type WidgetLayout } from '../desktop-model';
import { WindowContext, type WindowObject, cloneWindowSession, releaseWindowSession, readingPositions } from '../window-context';
import { Diagnostics } from '../diagnostics';
import { GlassSurface } from '../components/glass-surface';
import { useMaterialStyle } from '../components/material-provider';
import { Sheet } from '../components/ui/sheet';
import {CLIDocumentDialog} from '../apps/cli-document-dialog';
import { requestSync, setGlassResizing, setGlassInteracting } from '../vendor/liquid-surface';
import { useMaterial } from '../components/material-provider';
import {useHostTheme} from '../components/host-theme';
import {WorkbenchBackdrop} from '../components/workbench-backdrop';
import {barGlassIntensity, desktopAppearance} from '../material-settings';
export interface AppWindow { recordId?:string; installation?:string; id: string; groupId:string; appId: string; releaseDigest?: string; search: string; bounds: Bounds; normal: Bounds; mode: 'normal' | 'max' | 'left' | 'right'; minimized: boolean; z: number; object?:WindowObject|null }
const bootSearch = location.search;
function UnavailableRestoredApplication(){const url=documentRecovery.exportURL();return <div className="app-loading" role="alert"><p>原应用包暂不可用。窗口与恢复记录已保留，请在应用管理中核对安装状态。</p>{url&&<a href={url} download>导出窗口恢复记录</a>}</div>;}
function windowDefinition(model:AppWindow):AppDefinition{return appDefinition(model.appId,model.releaseDigest)??{id:model.appId,name:model.object?.title||model.appId,icon:Monitor,component:UnavailableRestoredApplication,multiInstance:false,defaultSize:{width:800,height:600},minSize:{width:320,height:240}};}
const stableDesktopCompactor = { ...noCompactor, allowOverlap: true };
type WindowArea = Pick<Bounds, 'width' | 'height'>;
type GridGesture = { cancelled?: boolean; stored: WidgetLayout[]; projected: WidgetLayout[]; cols: number; cache: Map<string, WidgetLayout[]> };
function resolveGridGesture(gesture: GridGesture, item: WidgetLayout, resize = false) {
  if (gesture.cancelled) return gesture.stored;
  const key = JSON.stringify([item.i, item.x, item.y, resize ? item.w : null, resize ? item.h : null]);
  let settled = gesture.cache.get(key);
  if (!settled) { settled = settleWidgetDrop(gesture.stored, gesture.projected, item.i, item, gesture.cols, resize); gesture.cache.set(key, settled); }
  return settled;
}
function normalPrefs() { try { return readDesktop(localStorage, widgets.map(w => ({ i: w.id, x: 0, y: 0, ...w.defaultSize, minW: w.minSize.w, minH: w.minSize.h }))); } catch { return defaultDesktop(); } }
const AppFrame = memo(function AppFrame({ draft, place, menus, model, active, hidden, area, ratio, activate, change, close, action, navigate, diagnostics, openApp }: { draft?:Bounds; place:(id:string,target:SnapTarget)=>void; menus:WindowMenus; openApp: OpenApp; model: AppWindow; active: boolean; hidden: boolean; area: WindowArea; ratio:number; activate: (id: string) => void; change: (id: string, changes: Partial<AppWindow>) => void; close: (id: string) => void; action: (id: string, action: string) => void; navigate: (id: string, values: Record<string, string | null>, replace?: boolean) => void; diagnostics: () => void }) {
  const {settings:material}=useMaterial();
  const [toolbarHost, setToolbarHost] = useState<HTMLDivElement | null>(null);
  useEffect(()=>{if(!toolbarHost||!active||hidden||model.minimized)return;return installWindowToolbarHints(toolbarHost);},[toolbarHost,active,hidden,model.minimized]);
  const [contentHost, setContentHost] = useState<HTMLDivElement | null>(null), [overlayHost, setOverlayHost] = useState<HTMLDivElement | null>(null);
  const [about,setAbout]=useState(false);
  const [cliDocs,setCLIDocs]=useState(false);
  const closeState=useSyncExternalStore(useCallback(listener=>windowClose.subscribe(model.id,listener),[model.id]),useCallback(()=>windowClose.get(model.id),[model.id]));
  const closing=closeState.phase==='checking'||closeState.phase==='closing';
  useEffect(()=>()=>windowClose.release(model.id),[model.id]);
  useEffect(()=>menus.registerAbout(()=>setAbout(true)),[menus]);
  useEffect(()=>menus.registerCLIDocs(()=>setCLIDocs(true)),[menus]);
  const titlebar = useRef<HTMLElement>(null);
  const root = useRef<HTMLDivElement>(null), rnd = useRef<Rnd>(null);
  // react-rnd computes its parent offset on mount. A display:none frame has
  // a zero rect, so restoring it later would apply its x/y a second time.
  // Keep only that first layout measurable and hide it before the first paint.
  const concealed=hidden||model.minimized;
  const [measuring,setMeasuring]=useState(concealed);
  useLayoutEffect(()=>{if(measuring)setMeasuring(false);},[measuring]);
  const focusAnchor=useRef<HTMLElement|null>(null);
  const gesture=useRef<ReturnType<typeof windowGeometry.begin>|null>(null),[interaction,setInteraction]=useState<'idle'|'moving'|'resizing'>('idle');
  useEffect(()=>()=>{gesture.current?.finish();},[]);
  const windowOverlays=useMemo(()=>overlays.forOwner(model.id),[model.id]);
  const localCommands=useMemo(()=>windowCommands(model.id),[model.id]);
  useLayoutEffect(()=>{if(active&&!model.minimized&&!hidden)overlays.setActiveOwner(model.id);else if(overlays.stack.getActiveOwner()===model.id)overlays.setActiveOwner(null);overlays.reconcile();},[model.id,active,model.minimized,hidden]);
  useEffect(()=>()=>{overlays.removeOwner(model.id);commandRegistry.removeOwner(model.id);if(overlays.stack.getActiveOwner()===model.id)overlays.setActiveOwner(null);},[model.id]);
  useEffect(()=>{
    if(!active||model.minimized||hidden)return;
    const frame=requestAnimationFrame(()=>{
      const owner=root.current,anchor=focusAnchor.current;
      if(!owner||owner.contains(document.activeElement)||document.activeElement?.closest('.work-strip,.work-tray,dialog[open],.dock-context-menu'))return;
      // Announce a newly activated window without arming Close. Tab still starts at the first key.
      const target=anchor&&owner.contains(anchor)&&!anchor.closest('[inert],[hidden],:disabled')&&anchor.getClientRects().length?anchor:owner;
      target.focus({preventScroll:true});
    });
    return()=>cancelAnimationFrame(frame);
  },[active,model.minimized,hidden]);
  const definition = windowDefinition(model);
  const search = useMemo(() => new URLSearchParams(model.search), [model.search]);
  const nav = useCallback((values: Record<string, string | null>, replace?: boolean) => navigate(model.id, values, replace), [model.id, navigate]);
  const setObject=useCallback((object:WindowObject|null)=>change(model.id,{object}),[model.id,change]);
  const context = useMemo(() => ({ registerMenu:menus.registerMenu, registerSettings:menus.registerSettings, id: model.id, active, enabled: !model.minimized && !hidden, root, toolbarHost, contentHost, overlayHost, setObject, session:undefined, overlays:windowOverlays,commands:localCommands }), [model.id, active, model.minimized, hidden, toolbarHost, contentHost, overlayHost, setObject,windowOverlays,localCommands]);
  const snap=useSnapPreview(area,ratio);
  const pull=usePullWindow(model,area,definition.minSize,snap,place,change);
  const maximized=model.mode==='max'&&!pull.bounds;
  const b = draft ?? pull.bounds ?? frameBounds(model,area,ratio,definition.minSize);
  const rebindRelease=useCallback(async(digest:string)=>{await refreshApplications();if(!appDefinition(model.appId,digest))throw Error('新应用版本尚不可用，请稍后重试。');change(model.id,{releaseDigest:digest});},[model.id,model.appId,change]);
  const Component = definition.component;
  const syncGlass = () => requestSync(root.current?.closest('.os-window'));
  const resizing = (value: boolean) => setGlassResizing(root.current?.closest('.os-window') ?? null, value);
  useEffect(() => { const node = root.current?.closest('.os-window') ?? null; return () => setGlassResizing(node, false); }, []);
  const beginGeometry=(kind:'moving'|'resizing')=>{activate(model.id);const start={...b};setInteraction(kind);gesture.current=windowGeometry.begin(model.id,()=>{snap.finish();rnd.current?.updatePosition({x:start.x,y:start.y});rnd.current?.updateSize({width:start.width,height:start.height});setInteraction('idle');syncGlass();});};
  const finishGeometry=()=>{const current=gesture.current,cancelled=current?.finish()??false;if(cancelled)current?.restore();gesture.current=null;setInteraction('idle');return cancelled;};
  useEffect(()=>{ const element=titlebar.current;const doubleClick=(event:MouseEvent)=>{if(!(event.target as HTMLElement).closest(titlebarControls))action(model.id,'max');};const contextMenu=(e:MouseEvent)=>{if(ordinary(model)&&!(e.target as HTMLElement).closest(titlebarControls)){e.preventDefault();action(model.id,'move');}};
    element?.addEventListener('contextmenu',contextMenu);element?.addEventListener('dblclick',doubleClick);
    return()=>{element?.removeEventListener('contextmenu',contextMenu);element?.removeEventListener('dblclick',doubleClick);};},[model.id,action]);
  return <>{snap.preview}<Rnd ref={rnd} bounds="parent" position={{ x: b.x, y: b.y }} size={{ width: b.width, height: b.height }} minWidth={Math.min(definition.minSize.width, b.width)} minHeight={Math.min(definition.minSize.height, b.height)} enableResizing={model.mode === 'normal'} disableDragging={model.mode !== 'normal'} enableUserSelectHack={false} dragHandleClassName="os-titlebar" cancel={titlebarControls} style={{ zIndex: model.z, visibility: measuring ? 'hidden' : undefined, display: concealed && !measuring ? 'none' : undefined }}
    onDragStart={event => {
      beginGeometry('moving');
      const host=root.current?.closest<HTMLElement>('.os-window-area');
      if(host)snap.start(event,host);
    }} onDrag={()=>{if(gesture.current?.cancelled){gesture.current.restore();return false;}syncGlass();}} onDragStop={(event,d)=>{
      const edge=snap.finish(event);
      if(finishGeometry())return;
      if(edge&&typeof edge==='object')place(model.id,edge);
      else if(edge)action(model.id,edge);
      else {
        const bounds=fitBounds({...b,x:d.x,y:d.y},area,definition.minSize);
        if(bounds.x!==b.x||bounds.y!==b.y)change(model.id,{bounds,normal:bounds});
      }
      syncGlass();
    }}
    onResizeStart={() => { beginGeometry('resizing'); resizing(true); }} onResize={()=>{if(gesture.current?.cancelled){gesture.current.restore();return;}syncGlass();}} onResizeStop={(_, __, element, ___, position) => { if(finishGeometry()){resizing(false);return;}const bounds = fitBounds({ ...position, width: element.offsetWidth, height: element.offsetHeight }, area, definition.minSize); change(model.id, { bounds, normal: bounds }); resizing(false); }}>
    <WindowContext.Provider value={context}><UIProvider asChild role="content" config={{theme:material.themeMode,motion:material.motion?'system':'reduced'}} environment={{owner:model.id,active,enabled:!model.minimized&&!hidden,visible:!model.minimized&&!hidden,toolbarHost,contentHost,overlayHost,overlays:windowOverlays,commands:localCommands,capabilities:{frost:CSS.supports('backdrop-filter','blur(1px)'),glass:false}}}>
      <WindowFrame ref={root} onPointerDownCapture={pull.begin} className={`os-window ${active?'is-active':''} ${maximized?'is-maximized':''} ${b.width<definition.minSize.width?'is-narrow-window':''}`} windowId={model.id} label={`${definition.name}窗口 ${model.id.slice(-4)}`} active={active} interaction={pull.bounds?'moving':interaction} maximized={maximized} minimized={model.minimized} closePending={closing} closeError={closeState.error} data-close-state={closeState.phase}
       tabIndex={-1} onFocusCapture={event=>{if(event.target!==event.currentTarget&&event.target instanceof HTMLElement&&!event.target.closest('.window-lights'))focusAnchor.current=event.target;}} onActivateIntent={()=>activate(model.id)} onCloseIntent={()=>close(model.id)} onMinimizeIntent={()=>action(model.id,'min')} onMaximizeIntent={()=>action(model.id,'max')}
       headingAction={ordinary(model)&&<button className="work-move" title="移动到桌面" aria-label="移动到桌面" onClick={()=>action(model.id,"move")}>•••</button>} headerRef={titlebar} headerClassName="os-titlebar" controlsClassName="window-lights" toolbarClassName="window-toolbar-host ksf-sdk-surface ksf-toolbar-refined" toolbarRef={setToolbarHost}
       appearance={<GlassSurface hostChrome profile="window" mode="native-frost" scaleBlurByIntensity/>} bodyClassName="os-app-root" contentClassName="os-app-content" overlayClassName="os-app-overlays" contentRef={setContentHost} overlayRef={setOverlayHost}
       auxiliary={<>
    <Sheet open={about} onOpenChange={setAbout} title={'关于 '+definition.name} solid><p>{definition.release?.manifest.description??'KSF 内置应用商店'}</p><p>{definition.release?'版本 '+definition.release.manifest.version:'随 KSF 工作台提供'}</p>{definition.release?.manifest.author&&<p>{definition.release.manifest.author}</p>}</Sheet>
    {definition.release?.manifest.cli&&<CLIDocumentDialog release={definition.release} open={cliDocs} onOpenChange={setCLIDocs}/>}</>}>
       <Suspense fallback={<div className="app-loading">正在打开应用…</div>}><Component search={search} navigate={nav} onDiagnostics={diagnostics} openApp={openApp} onReleaseChanged={rebindRelease}/></Suspense>
      </WindowFrame></UIProvider></WindowContext.Provider>
  </Rnd></>;
});
const initialWindow=history.state?.ksfWindow;
const oldDesktop=(()=>{try{return browserSeed(localStorage);}catch{return undefined;}})();
export function Desktop() {
  useLayoutEffect(()=>{window.dispatchEvent(new Event('ksf:frontend-ready'));},[]);
  const theme=useHostTheme();
  const menuControllers=useRef(new Map<string,WindowMenus>());
  const menuFor=useCallback((id:string)=>{let menus=menuControllers.current.get(id);if(!menus){menus=createWindowMenus();menuControllers.current.set(id,menus);}return menus;},[]);
  const applicationRevision = useApplications();
  const shortcuts=useMemo(()=>applicationShortcuts(),[applicationRevision]);
  const windowArea = useRef<HTMLDivElement>(null), settingsAnchor = useRef<HTMLButtonElement>(null),settingsNavigation=useRef<(action:()=>void)=>void>(action=>action()), launcherAnchor=useRef<HTMLButtonElement>(null);
  const getArea = useCallback((): WindowArea => ({ width: windowArea.current?.clientWidth ?? innerWidth, height: windowArea.current?.clientHeight ?? innerHeight }), []);
  const preferenceState=useInstancePreferences(desktopPreferences);
  const [work]=useState(()=>{const result=new WorkController();result.seed=oldDesktop;return result;});
  const [,renderWork]=useState(0);
  const [moving,setMoving]=useState('');
  const [dividerDraft,previewDivider]=useState<Map<string,Bounds>|null>(null);
  const [arrangement,arrange]=useState<Arrangement|null>(null);
  const [pendingCreate,setPendingCreate]=useState('');
  // Never release or reparent live windows against an unconfirmed removal.
  const committed=desktopPreferences.getSaveSnapshot().committed?.value.value;
  const catalog=preferenceState.dirty&&committed?.groups.some(g=>!preferenceState.value.groups.some(x=>x.id===g.id))?committed:preferenceState.value;
  const preferences=useMemo(()=>({...catalog,activeGroupId:work.current||catalog.activeGroupId}),
    [catalog,work.current]);
  const prefsRef=useRef(preferences);prefsRef.current=preferences;
  const [windows, setWindows] = useState<AppWindow[]>([]), windowsRef = useRef(windows);
  const [active, setActive] = useState<string | null>(null), activeRef = useRef(active), z = useRef(10);
  const [desktop, setDesktop] = useState(() => !isDeepLink(bootSearch)), [area, setArea] = useState(getArea);
  const [ratios,setRatios]=useState(()=>new Map<string,number>());
  const ratiosRef=useRef(ratios);ratiosRef.current=ratios;
  const setRatio=useCallback((value:number)=>{
    const id=currentGroup(prefsRef.current).id;
    work.saveRatio(id,value);setRatios(previous=>new Map(previous).set(id,value));
  },[]);
  const desktopRef=useRef(desktop);desktopRef.current=desktop;
  const recovery=useSyncExternalStore(documentRecovery.subscribe,documentRecovery.getSnapshot,documentRecovery.getSnapshot);
  const booted=useRef(false);
  const restoring=useRef<{token:string;ids:string[]}|null>(null);
  useLayoutEffect(()=>{
    const pending=restoring.current;if(!pending)return;
    if(pending.ids.some(id=>!windows.some(model=>model.id===id)||!document.querySelector(`[data-window-id="${CSS.escape(id)}"]`)))return;
    restoring.current=null;documentRecovery.restored(pending.token);
  },[windows]);
  const [settings, setSettings] = useState(false), [settingsTab, setSettingsTab] = useState<SettingsTab>('instance'), [library, setLibrary] = useState(false), [launcher,setLauncher]=useState(false), [keyboard, setKeyboard] = useState<string | null>(null);
  // Keep the loaded settings window mounted so its navigation and draft guards survive.
  const [settingsVisited,setSettingsVisited]=useState(false);
  const [startNewGroup, setStartNewGroup] = useState(false), [groupEditorKey, setGroupEditorKey] = useState(0), [pendingGroup, setPendingGroup] = useState<string | null>(null);
  const openLauncher = useCallback(()=>setLauncher(true),[]);
  const selectedGroup = currentGroup(preferences);
  const ratio=ratios.get(selectedGroup.id)??.5;
  const groupRef=useRef(selectedGroup.id);
  const showingDesktop=useRef(new Set<string>());
  const [movingCard, setMovingCard] = useState(false);
  const dockSize=dockIconSize(work.state?.size??preferences.dock?.iconSize);
  const [editing, setEditing] = useState(false);
  const [contextPoint,setContextPoint]=useState<{x:number;y:number;card?:{id:string;group:string;anchor:HTMLElement}}|null>(null);
  const [clockSettings,setClockSettings]=useState<string|null>(null);
  const closeContext=useCallback(()=>setContextPoint(null),[]);
  const [updateHost,setUpdateHost]=useState<HTMLSpanElement|null>(null);
  const destinations=useRef<HTMLDivElement>(null);
  const [landing,setLanding]=useState<Landing|null>(null);
  const saved=preferenceStatus(preferenceState.status);
  useEffect(()=>{setEditing(false);},[preferenceState.discardVersion]);
  const openSettings = useCallback((tab?: SettingsTab) => settingsNavigation.current(()=>{if(tab)setSettingsTab(tab);else setSettingsTab(last=>last==='runtime'||last==='diagnostics'?'instance':last);setGroupEditorKey(value=>value+1);setSettingsVisited(true);setSettings(true);}),[]);
  const openDiagnostics = useCallback(() => openSettings('diagnostics'), [openSettings]);
  const materialStyle = useMaterialStyle(), { settings: material } = useMaterial();
  const grid = useRef<HTMLDivElement>(null), [gridWidth, setGridWidth] = useState(innerWidth - 40);
  const desktopLayout = desktopAppearance(material.desktop);
  const frost = barGlassIntensity(material.barGlassIntensity);
  const [gridHeight,setGridHeight]=useState(Math.max(1,innerHeight-180));
  const gridMetrics=desktopMetrics(gridWidth,gridHeight,desktopLayout.iconSize,desktopLayout.gap);
  const desktopIconSize=gridMetrics.iconSize;
  const desktopCaptionWidth=gridMetrics.cell+gridMetrics.gap-2;
  const backgroundApps=useBackgroundApps();
  const [shortcutError,setShortcutError]=useState('');
  useEffect(()=>{
    if(!applicationsReady||editing||movingCard)return;
    void desktopPreferences.reconcile(value=>reconcileApplicationShortcuts(value,shortcuts,gridMetrics.cols,()=>`app-${randomId()}`)).then(()=>setShortcutError(''),error=>setShortcutError((error as Error).message));
  },[applicationRevision,shortcuts,editing,movingCard,gridMetrics.cols,preferences,preferenceState.status]);
  const apply = useCallback((change: (current: AppWindow[]) => AppWindow[]) => { const next = change(windowsRef.current); work.changed(windowsRef.current,next);windowsRef.current = next; setWindows(next); }, []);
  const writeURL = useCallback((search: string, id: string | null, replace = false) => { history[replace ? 'replaceState' : 'pushState']({ ksfWindow: id }, '', location.pathname + (search ? '?' + search : '')); }, []);
  const persist = useCallback((next: typeof preferences) => {
    const previous=prefsRef.current;
    const created=next.groups.find(g=>!previous.groups.some(x=>x.id===g.id));
    if(created)setPendingCreate(created.id);
    if(previous.activeGroupId!==next.activeGroupId&&!created&&next.groups.some(g=>g.id===previous.activeGroupId))work.go(next.activeGroupId);
    if(JSON.stringify(shared(previous))!==JSON.stringify(shared(next))){
      // Reordering legacy groups must not change the default during the first v4 write.
      next={...next,defaultDesktopId:next.defaultDesktopId??homeOf(previous)};
      prefsRef.current={...next,activeGroupId:work.current||next.activeGroupId};
      desktopPreferences.update(shared(next));
    }
  },[work]);
  // Selection and asynchronous foregrounding both pass through this policy.
  // Keep the desktop list available for consecutive selections.
  const closeSettingsOnSwitch=()=>{if(settingsTab!=='desktop')setSettings(false);};
  work.host={
    prefs:()=>prefsRef.current, frames:()=>windowsRef.current, size:getArea, nextZ:()=>++z.current,
    refresh:()=>renderWork(n=>n+1),
    replace:list=>{windowsRef.current=list;setWindows(list);},
    ratio:(id,value)=>setRatios(prev=>new Map(prev).set(id,value)),
    release:list=>{
      work.host.replace(windowsRef.current.filter(w=>!list.some(item=>item.id===w.id)));
      for(const w of list){releaseWindowSession(w.id);menuControllers.current.delete(w.id);}
    },
    foreground:(id,focused,reveal)=>{
      if(reveal)showingDesktop.current.delete(id);
      const switched=prefsRef.current.activeGroupId!==id;
      prefsRef.current={...prefsRef.current,activeGroupId:id};
      if(switched){
        work.host.replace(windowsRef.current.map(w=>ordinary(w)?w:{...w,minimized:true,groupId:id}));
        closeSettingsOnSwitch();setKeyboard(null);setFocused(false);
      }
      const visible=desktopWindows(windowsRef.current,id);
      const next=visible.find(w=>w.id===focused)??visible[0];
      activeRef.current=next?.id??null;setActive(activeRef.current);
      const hide=!next||showingDesktop.current.has(id);
      setDesktop(hide);writeURL(hide?'':next.search,hide?null:next.id,true);
    }
  };
  useLayoutEffect(()=>{
    if(!preferenceState.ready||preferenceState.dirty||!work.ready)return;
    void work.catalog(catalog);
    if(pendingCreate&&catalog.groups.some(g=>g.id===pendingCreate)){setPendingCreate('');work.go(pendingCreate);}
  },[catalog,preferenceState.ready,preferenceState.dirty,pendingCreate,work.ready]);
  useLayoutEffect(()=>{if(preferenceState.ready&&recovery.instanceId)selectWallpaperDesk(selectedGroup.id,recovery.instanceId,!!oldDesktop&&oldDesktop.ids.some(id=>catalog.groups.some(g=>g.id===id)));},[selectedGroup.id,recovery.instanceId,preferenceState.ready]);
  // A desktop switch changes visibility, never the windows' minimized flags.
  // Keep every frame mounted so switching also preserves unsaved application state.
  useLayoutEffect(()=>{
    const id=selectedGroup.id;
    if(!preferenceState.ready)return;
    const ids=new Set(preferences.groups.map(g=>g.id));
    if(groupRef.current!==id){
      groupRef.current=id;
      const visible=desktopWindows(windowsRef.current,id);
      const requested=visible.find(w=>w.id===activeRef.current);
      const next=requested??visible[0];
      const hide=!next||showingDesktop.current.has(id);
      activeRef.current=next?.id??null;
      setActive(activeRef.current);
      setDesktop(hide);
      setKeyboard(null);
      writeURL(hide?'':next.search,hide?null:next.id,true);
      requestAnimationFrame(requestSync);
    }
    for(const key of showingDesktop.current)if(!ids.has(key))showingDesktop.current.delete(key);
    if([...ratiosRef.current.keys()].some(key=>!ids.has(key)))
      setRatios(prev=>new Map([...prev].filter(([key])=>ids.has(key))));
  },[selectedGroup.id,preferences.groups,preferenceState.ready,apply,writeURL]);
  useLayoutEffect(()=>{
    if(!desktop)showingDesktop.current.delete(selectedGroup.id);
  },[desktop,windows,selectedGroup.id]);
  const moves=useDesktopMoves(preferences,editing,desktop,gridMetrics.cols,persist);
  const {draft,setDraft}=moves;
  const changeDockSize=(value:number)=>work.preference('size',dockIconSize(value));
  const changeDockPin=(id:string,pinned:boolean,restoreDockFocus=false)=>{
    persist(setDockPinned(prefsRef.current,id,pinned));
    if(restoreDockFocus&&!pinned&&!windowsRef.current.some(window=>window.appId===id))requestAnimationFrame(()=>launcherAnchor.current?.focus({preventScroll:true}));
  };
  const saveDockOrder=(order:string[])=>{
    const current=prefsRef.current.dock?.pinnedAppIds??[],next=[...order.filter(id=>current.includes(id)),...current.filter(id=>!order.includes(id))];
    if(JSON.stringify(current)!==JSON.stringify(next))persist({...prefsRef.current,dock:{...prefsRef.current.dock,iconSize:dockIconSize(prefsRef.current.dock?.iconSize),pinnedAppIds:next}});
  };
  const dockSort=useDockSort(preferences.dock?.pinnedAppIds??[],saveDockOrder,()=>setLauncher(false),material.motion);
  useEffect(()=>{
    if(material.motion && grid.current && !movingCard && !dockSort.dragging)return installIconHover(grid.current);
  },[material.motion,movingCard,dockSort.dragging,editing]);
  const documentBusy=useRef(false);documentBusy.current=editing||movingCard||!!dockSort.preview;
  useLayoutEffect(()=>{
    const capture=()=>{work.remember();return parseDocumentWindowSet({schemaVersion:1,frontendReleaseId:getUIRuntime().frontendReleaseId,
      windows:windowsRef.current.map(model=>({id:model.id,groupId:model.groupId,appId:model.appId,...(model.releaseDigest?{releaseDigest:model.releaseDigest}:{}),search:model.search,bounds:{...model.bounds},normal:{...model.normal},mode:model.mode,minimized:model.minimized,z:model.z,
        ...(model.object!==undefined?{object:model.object===null?null:{title:model.object.title,...(model.object.detail!==undefined?{detail:model.object.detail}:{})}}:{})})),
      activeId:activeRef.current,desktop:desktopRef.current,activeGroupId:currentGroup(prefsRef.current).id});};
    const detach=documentRecovery.attach({capture,topology:()=>JSON.stringify([capture(),apps.map(app=>[app.id,app.release?.digest??'builtin'])]),prepare:async request=>{
      return preparePreferenceReload([desktopPreferences,appearancePreferences],request.signal,()=>documentBusy.current);
    }});
    void documentRecovery.initialize();return detach;
  },[]);
  useEffect(()=>{desktopPreferences.hold(editing || movingCard || !!dockSort.preview);return()=>desktopPreferences.hold(false);},[editing,movingCard,dockSort.preview]);
  const moveDockPin=(id:string,direction:-1|1)=>{const ids=prefsRef.current.dock?.pinnedAppIds??[],target=ids[ids.indexOf(id)+direction];if(target)saveDockOrder(reorderDockPins(ids,id,target));};
  const activate = useCallback((id: string) => {
    const model = windowsRef.current.find(w => w.id === id); if (!model) return;
    if(work.busy&&model.groupId!==prefsRef.current.activeGroupId)return;
    if(model.groupId!==prefsRef.current.activeGroupId){
      if(ordinary(model))work.go(model.groupId);
      else apply(list=>list.map(w=>w.id===id?{...w,groupId:prefsRef.current.activeGroupId}:w));
    }
    overlays.setActiveOwner(id);setDesktop(false);
    if (activeRef.current === id&&!model.minimized) return;
    activeRef.current = id; setActive(id); setDesktop(false);
    apply(list => list.map(w => w.id === id ? { ...w, minimized: false, z: ++z.current } : w)); writeURL(model.search, id, true);
  }, [apply, writeURL,persist]);
  const openApp = useCallback((appId: string, search = '', fresh = false, fixedId?: string, deep = false, cloneFrom?: string) => {
    if(['expired','disconnected'].includes(frontendClient.getSnapshot().phase))return;
    const def = apps.find(a => a.id === appId); if (!def) return;
    if(!fresh&&def.multiInstance&&!search&&work.openPlanned(appId))return;
    const explicitSearch = search.replace(/^\?/, '').length > 0;
    search = appSearch(appId, search);
    const resource = resourceKey(appId, search);
    const groupId=currentGroup(prefsRef.current).id;
    const local=windowsRef.current.filter(w=>w.groupId===groupId);
    const existing = (!fresh || !def.multiInstance) && (def.multiInstance?local:windowsRef.current).filter(w => w.appId === appId && (!def.multiInstance || !resource || resourceKey(appId, w.search) === resource)).sort((a,b)=>Number(a.minimized)-Number(b.minimized)||b.z-a.z)[0];
    if (existing) { apply(list => list.map(w => w.id === existing.id ? { ...w, minimized: false, ...(explicitSearch ? {search} : {}) } : w)); activeRef.current = null; activate(existing.id); return; }
    const id = fixedId ?? `window-${randomId()}`;
    const base = appId === 'com.ksf.conversations' ? prefsRef.current.bounds : { ...prefsRef.current.bounds, ...def.defaultSize };
    const saved = placements.read(documentRecovery.getSnapshot().instanceId, appId);
    const {normal:bounds,mode,ratio:divider} = openingPlacement(saved,base,deep,local,appId);
    if (divider !== undefined&&!local.some(ordinary)) setRatio(divider);
    // AppFrame fits the stored bounds to the current viewport without shrinking the saved size.
    if (cloneFrom) cloneWindowSession(cloneFrom, id);
    const model: AppWindow = { id, groupId, appId, ...(def.multiInstance?{recordId:randomId(),installation:applicationShortcuts().find(x=>x.id===appId)?.installationId}:{}), releaseDigest: def.release?.digest, search: search.replace(/^\?/, ''), bounds, normal: bounds, mode, minimized: false, z: ++z.current };
    apply(list => [...list, model]); activeRef.current = id; setActive(id); setDesktop(false); writeURL(model.search, id, deep);
  }, [activate, apply, writeURL]);
  const open = useCallback((search: string, fresh = false) => openApp('com.ksf.conversations', search, fresh), [openApp]);
  const navigate = useCallback((id: string, values: Record<string, string | null>, replace = false) => {
    const current = windowsRef.current.find(w => w.id === id); if (!current) return;
    const search = appSearch(current.appId, patchSearch(current.search, values));
    // Background apps may update their route without taking over the desktop.
    if(current.groupId!==currentGroup(prefsRef.current).id){
      if(search!==current.search)apply(list=>list.map(w=>w.id===id?{...w,search}:w));
      return;
    }
    if(current.minimized)apply(list=>list.map(window=>window.id===id?{...window,minimized:false}:window));
    activate(id);
    if (search === current.search) return;
    apply(list => list.map(w => w.id === id ? { ...w, search } : w));
    if (activeRef.current === id) writeURL(search, id, replace);
  }, [apply, writeURL]);
  const change = useCallback((id: string, changes: Partial<AppWindow>) => { apply(list => list.map(w => w.id === id ? { ...w, ...changes } : w)); }, [apply]);
  // During a gesture the frames render the draft. Persist all affected
  // windows together on release, without writing intermediate positions.
  const commitDivider=(changes:Map<string,Bounds>)=>{
    apply(list=>list.map(w=>{
      const bounds=changes.get(w.id);
      return bounds?{...w,bounds,normal:bounds}:w;
    }));
    requestAnimationFrame(requestSync);
  };
  const place=useCallback((id:string,target:SnapTarget)=>{
    const groupId=currentGroup(prefsRef.current).id;
    if(!windowsRef.current.some(w=>w.id===id&&w.groupId===groupId&&!w.minimized))return;
    const area=getArea();
    if(!availableLayouts(area).includes(target.layout))return;
    const bounds=cellBounds(target,area);
    activate(id);
    change(id,{mode:'normal',normal:bounds,bounds});
    arrange({groupId,windowId:id,target});
    requestAnimationFrame(requestSync);
  },[activate,change,getArea]);
  const fill=(choice:SnapChoice,target:SnapTarget)=>{
    if(!arrangement||arrangement.groupId!==currentGroup(prefsRef.current).id)return;
    const {appId,windowId}=choice;
    const def=apps.find(a=>a.id===appId);
    if(!def)return;
    const local=windowsRef.current.find(w=>w.id===windowId&&w.appId===appId&&w.groupId===arrangement.groupId);
    if(windowId&&!local)return;
    // Single-instance tools follow their existing activation rules. Ordinary
    // apps open a fresh local window unless a specific window was picked.
    const existing=local??(!def.multiInstance?windowsRef.current.find(w=>w.appId===appId):undefined);
    const id=existing?.id??('window-'+randomId());
    if(existing)activate(id);
    else openApp(appId,'',true,id);
    if(!windowsRef.current.some(w=>w.id===id&&w.groupId===arrangement.groupId))return;
    const bounds=cellBounds(target,getArea());
    change(id,{mode:'normal',normal:bounds,bounds,minimized:false});
    requestAnimationFrame(requestSync);
    return id;
  };
  const close = useCallback((id: string) => {if(windowsRef.current.find(model=>model.id===id)?.minimized){apply(list=>list.map(model=>model.id===id?{...model,minimized:false}:model));activate(id);}return windowClose.request(id,async () => {
    const closing = windowsRef.current.find(w => w.id === id);
    if (closing) placements.remember(documentRecovery.getSnapshot().instanceId, closing, ratiosRef.current.get(closing.groupId)??.5);
    apply(list => list.filter(w => w.id !== id)); releaseWindowSession(id);menuControllers.current.delete(id);
    if (activeRef.current === id) { activeRef.current = null; const next = desktopWindows(windowsRef.current,currentGroup(prefsRef.current).id)[0]; if (next) activate(next.id); else { setActive(null); setDesktop(true); writeURL('', null, true); } }
  });}, [activate, apply, writeURL]);
  useEffect(()=>{const handler=async(appId:string)=>{for(const model of [...windowsRef.current].filter(item=>item.appId===appId))if(!await close(model.id))return false;return true;};applicationClosers.add(handler);return()=>{applicationClosers.delete(handler);};},[close]);
  const action = useCallback((id: string, kind: string) => {
    const model = windowsRef.current.find(w => w.id === id); if (!model) return;
    if(kind==='move'){setMoving(id);return;}
    if (kind === 'compare') { openApp(model.appId, model.search, true, undefined, false, id); return; }
    if (kind === 'keyboard') { setKeyboard(id); return; }
    if (kind === 'min') { change(id, { minimized: true }); activeRef.current = null; setActive(null); const next = desktopWindows(windowsRef.current,currentGroup(prefsRef.current).id)[0]; if (next) activate(next.id); else { setDesktop(true); writeURL('', null, true); } return; }
    activate(id); change(id, { mode: kind === 'max' ? model.mode === 'max' ? 'normal' : 'max' : kind as 'left' | 'right' }); requestAnimationFrame(requestSync);
  }, [activate, change, openApp, writeURL]);
  const [focused,setFocused]=useState(false);
  const toggleFocus=useCallback(()=>{
    if(!desktop){setDesktop(true);writeURL('',null);setFocused(true);}
    else setFocused(value=>!value);
  },[desktop,writeURL]);
  const showDesktop = () => { if (!desktop) { showingDesktop.current.add(selectedGroup.id);writeURL('', null); setDesktop(true); } else { const w = windowsRef.current.find(w => w.id === activeRef.current && !w.minimized); if (w) { writeURL(w.search, w.id); setDesktop(false); } } };
  useEffect(() => {
    if(recovery.phase!=='ready'||booted.current||(!preferenceState.ready&&preferenceState.status==='loading'))return;
    let live=true;
    void refreshApplications().catch(()=>{}).then(async()=>{
      if(!live||booted.current)return;
      booted.current=true;
      const prefs=prefsRef.current;
      const record=recovery.record;
      const resumed=record?recoverWindowGroups(record.value.windows,prefs.groups,homeOf(prefs),record.value.activeGroupId):undefined;
      if(record&&resumed){
        z.current=Math.max(10,...resumed.map(model=>model.z));
      }
      try{
        if(!preferenceState.ready)throw Error('桌面目录读取失败，未覆盖上次排列');
        await work.start(recovery.instanceId??'',prefs,resumed,record?.value.activeGroupId);
      }catch(e){
        work.broken=true;work.fail(e);
        if(resumed){work.host.replace(resumed);work.host.foreground(prefs.activeGroupId);}
        return;
      }
      if(record&&resumed){
        restoring.current={token:record.resumeToken,ids:resumed.map(w=>w.id)};
        work.host.replace([...resumed]);work.host.foreground(work.current,record.value.activeId??undefined);
        if(record.value.desktop){showingDesktop.current.add(work.current);setDesktop(true);}
      }
      await work.restoreOpen();
      if(!record&&isDeepLink(bootSearch)&&!initialWindow){
        openApp(appFromSearch(bootSearch),bootSearch,false,undefined,true);
      }
    });return()=>{live=false;};
  },[recovery,openApp,apply,writeURL,preferenceState.ready,preferenceState.status]);
  useLayoutEffect(() => {
    const element = windowArea.current; if (!element) return;
    const resize = () => { const next = getArea(); setArea(current => current.width === next.width && current.height === next.height ? current : next); requestSync(); };
    resize();
    const observer = new ResizeObserver(resize); observer.observe(element);
    return () => observer.disconnect();
  }, [getArea]);
  const previousArea=useRef(area);
  useLayoutEffect(()=>{
    const previous=previousArea.current;
    previousArea.current=area;
    if(previous.width===area.width&&previous.height===area.height)return;
    // Reflow tiled rectangles when the Dock or viewport changes. A resize
    // alone must not overwrite a layout edited by another browser page.
    const adjusted=reflowTiles(windowsRef.current,previous,area);
    if(adjusted.size)work.host.replace(windowsRef.current.map(w=>{
      const bounds=adjusted.get(w.id);
      return bounds?{...w,bounds,normal:bounds}:w;
    }));
  },[area,work]);
  useEffect(()=>{
    if(arrangement&&(desktop||selectedGroup.id!==arrangement.groupId||
      !availableLayouts(area).includes(arrangement.target.layout)||
      !windows.some(w=>w.id===arrangement.windowId&&w.groupId===arrangement.groupId&&!w.minimized)))arrange(null);
  },[desktop,selectedGroup.id,area,windows,arrangement]);
  useEffect(() => {
    const pop = () => { const search = location.search; if (!isDeepLink(search)) { setDesktop(true); return; } const id = history.state?.ksfWindow, position = history.state?.ksfPosition; if (id && position) readingPositions.set(`${id}:${position.task}:${position.turn}`, position.scroll); const w = windowsRef.current.find(w => w.id === id); if (w && w.appId === appFromSearch(search)) { if(w.groupId!==prefsRef.current.activeGroupId)persist({...prefsRef.current,activeGroupId:w.groupId}); apply(list => list.map(x => x.id === id ? { ...x, search: search.slice(1), minimized: false, z: ++z.current } : x)); activeRef.current = id; setActive(id); setDesktop(false); } else openApp(appFromSearch(search), search, true, id, true); };
    window.addEventListener('popstate', pop); return () => window.removeEventListener('popstate', pop);
  }, [apply, openApp,persist]);
  useEffect(() => {
    const outside = (event: PointerEvent) => { for (const menu of document.querySelectorAll<HTMLDetailsElement>('details.os-menu[open]')) if (!menu.contains(event.target as Node)) menu.open = false; };
    const chosen = (event: MouseEvent) => { const target = event.target as HTMLElement; const menu = target.closest<HTMLDetailsElement>('details.os-menu'); if (target.closest('button') && menu) menu.open = false; };
    const escape = (event: KeyboardEvent) => { if (event.key !== 'Escape'||event.defaultPrevented||event.isComposing||event.keyCode===229||overlays.isManaged?.()) return; const menu = document.querySelector<HTMLDetailsElement>('details.os-menu[open]'); if (menu) { menu.open = false; menu.querySelector<HTMLElement>('summary')?.focus({ preventScroll: true }); } };
    document.addEventListener('pointerdown', outside); document.addEventListener('click', chosen); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('click', chosen); document.removeEventListener('keydown', escape); };
  }, []);
  useLayoutEffect(() => {
    const element = grid.current; if (!element) return;
    const viewport=element.parentElement!;
    const measure=()=>{
      // Measure available space independently of the centered, fixed-width grid.
      const style=getComputedStyle(viewport);
      const width=viewport.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
      const height=viewport.clientHeight;
      if(width<=0||height<=0)return;
      setGridWidth(width);setGridHeight(height);requestSync(element);
    };
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(viewport);observer.observe(element);
    return()=>{observer.disconnect();setGlassInteracting(element,false);};
  },[]);
  useLayoutEffect(() => {
    const element = grid.current; if (!element || !(editing || movingCard)) return;
    setGlassInteracting(element, true);
    return () => setGlassInteracting(element, false);
  }, [editing, movingCard]);
  const beginEdit = () => { setFocused(false);setSettings(false); setEditing(true); setDesktop(true); writeURL('', null); };
  const applyPreset=(mode:Preset)=>{
    const source=draft;
    beginEdit();
    setDraft(arrangeDesktop(source,mode,gridMetrics.cols));
  };
  const changeClock=()=>{
    const next=toggleClock(draft,'clock-'+randomId(),gridMetrics.cols);
    if(editing)setDraft(next);else persist(withGroupLayout(prefsRef.current,next));
  };
  const finish = () => { persist(moves.saveDraft()); setEditing(false); };
  const selectGroup = (id: string) => {
    if (!prefsRef.current.groups.some(group => group.id === id)) return;
    setFocused(false);
    closeSettingsOnSwitch();
    if (id !== prefsRef.current.activeGroupId && moves.dirty) { setPendingGroup(id); return; }
    if (id !== prefsRef.current.activeGroupId) { persist({ ...prefsRef.current, activeGroupId: id }); setEditing(false); }
  };
  const resolveGroup = (save: boolean) => { if (!pendingGroup) return; const next = save ? moves.saveDraft() : prefsRef.current; persist({ ...next, activeGroupId: pendingGroup }); setEditing(false); setPendingGroup(null); };
  const addWidget = (id: string) => {
    const definition = widgets.find(w => w.id === id)!;
    const base:WidgetLayout = { i: `card-${randomId()}`, appId:definition.appId,cardId:definition.cardId,name:definition.name,config:{}, x: 0, y: 0, ...definition.defaultSize, minW: definition.minSize.w, minH: definition.minSize.h };
    if (editing) setDraft(list => appendWidget(list, base, gridMetrics.cols));
    else persist(withGroupLayout(prefsRef.current, appendWidget(draft, base, gridMetrics.cols)));
  };
  const addApplication=(appId:string)=>{
    const app=shortcuts.find(item=>item.id===appId);if(!app?.hasWindow)return;
    const item:WidgetLayout={i:`app-${randomId()}`,kind:'app',appId,name:app.name,x:0,y:0,w:1,h:1,minW:1,minH:1};
    if(editing)setDraft(list=>appendWidget(list,item,gridMetrics.cols));
    else persist(withGroupLayout(prefsRef.current,appendWidget(draft,item,gridMetrics.cols)));
    setDesktop(true);writeURL('',null);
  };
  const editKey = (id: string, event: React.KeyboardEvent) => { if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return; event.preventDefault(); const dx = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0, dy = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0; moves.move(adjustWidgetLayout(draft, id, dx, dy, event.shiftKey, gridMetrics.cols),event.shiftKey); requestAnimationFrame(() => requestSync(grid.current)); };
  const configureCard=(id:string,value:unknown)=>{if(editing)setDraft(list=>list.map(item=>item.i===id?{...item,config:value}:item));else{const state=prefsRef.current;persist(withGroupLayout(state,currentGroup(state).layout.map(item=>item.i===id?{...item,config:value}:item)));}};
  const keyboardWindow = windows.find(w => w.id === keyboard), layout = fitWidgetLayout(draft, gridMetrics.cols);
  const cardTarget=contextPoint?.card;
  const contextCard=cardTarget?.group===selectedGroup.id ? layout.find(item=>item.i===cardTarget.id&&item.kind!=='app') : undefined;
  const contextApp=contextCard&&!isClock(contextCard)
    ? widgetDefinition(contextCard.appId??'com.ksf.conversations',contextCard.cardId??contextCard.i)?.appId
    : undefined;
  const showCardMenu=(id:string,event:React.MouseEvent<HTMLElement>|React.KeyboardEvent<HTMLElement>)=>{
    const tile=event.currentTarget;
    const target=event.target as Element;
    if(event.defaultPrevented||!tile.contains(target)||target.closest('input,textarea,[contenteditable=true],.external-card-overlays'))return;
    const anchor=tile.querySelector<HTMLElement>('.widget-drag-handle');
    if(!anchor)return;
    event.preventDefault();
    event.stopPropagation();
    const bounds=anchor.getBoundingClientRect();
    const point='clientX' in event && (event.clientX||event.clientY)
      ? {x:event.clientX,y:event.clientY}
      : {x:bounds.left+bounds.width/2,y:bounds.top+bounds.height/2};
    setContextPoint({...point,card:{id,group:selectedGroup.id,anchor}});
  };
  const gridGesture = useRef<GridGesture | null>(null);
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || !gridGesture.current) return;
      gridGesture.current.cancelled = true;
      setLanding(null);
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener('keydown', cancel, true);
    return () => document.removeEventListener('keydown', cancel, true);
  }, []);
  const beginGrid = () => {
    gridGesture.current = { stored: draft.map(item => ({ ...item })), projected: layout.map(item => ({ ...item })), cols: gridMetrics.cols, cache: new Map() };
  };
  const previewGrid = (next: Layout, item: WidgetLayout | null, placeholder: WidgetLayout | null,event:Event) => {
    const gesture = gridGesture.current;
    if (!item || !gesture) return;
    const settled = resolveGridGesture(gesture, item);
    const visible = fitWidgetLayout(settled, gesture.cols);
    applyGridPositions(next, visible, item.i);
    const landing = visible.find(value => value.i === item.i);
    const source=gesture.stored.find(value=>value.i===item.i);
    if(source && landing && !gesture.cancelled){
      const target=targetAt(destinations.current,event);
      setLanding(prev=>prev?.item.i===item.i && prev.item.x===landing.x && prev.item.y===landing.y && prev.target===target ?
        prev : {item:{...source,x:landing.x,y:landing.y,w:landing.w,h:landing.h},origin:gesture.projected.find(v=>v.i===item.i),target,neighbors:visible});
    }
    if (placeholder && landing) Object.assign(placeholder, { x: landing.x, y: landing.y });
  };
  const finishGrid = (next: Layout, item: WidgetLayout | null, resize = false,event?:Event) => {
    setLanding(null);
    if (!item) return;
    const gesture = gridGesture.current;
    const target=targetAt(destinations.current,event);
    if(gesture && target && !gesture.cancelled){
      applyGridPositions(next,gesture.projected);
      gridGesture.current=null;
      moves.transfer(item.i,target);
      return;
    }
    const original = gesture?.stored ?? draft;
    const cols = gesture?.cols ?? gridMetrics.cols;
    const settled = gesture ? resolveGridGesture(gesture, item, resize) : settleWidgetDrop(original, layout, item.i, item, cols, resize);
    const visible = fitWidgetLayout(settled, cols);
    // RGL retains its callback layout internally, including rejected drops.
    // Correct that same layout before it commits so snap-back works even when
    // the saved preferences have not changed.
    applyGridPositions(next, visible);
    gridGesture.current = null;
    if (!sameLayout(original,settled)) {
      moves.move(settled,resize);
      if (material.motion) landTile(grid.current,item.i);
    }
  };
  const keyboardBounds = keyboardWindow ? frameBounds(keyboardWindow,area,ratio,apps.find(app=>app.id===keyboardWindow.appId)?.minSize) : null;
  const showCardGrid = editing;
  const viewWindow=(id:string)=>{
    const model=windowsRef.current.find(w=>w.id===id);
    if(!model)return;
    if(model.minimized)change(id,{minimized:false});
    activeRef.current=null;
    activate(id);
  };
  const arrangePair=(ids:string[])=>{
    if(ids.length!==2||ids[0]===ids[1]||!ids.every(id=>apps.some(a=>a.id===id)))return;
    // Reuse the last real window of each application, including its current
    // document, instead of creating new sessions for an existing resource.
    const targets:string[]=[];
    for(const appId of ids){
      const found=windowsRef.current.filter(w=>w.groupId===selectedGroup.id&&w.appId===appId).sort((a,b)=>Number(a.minimized)-Number(b.minimized)||b.z-a.z)[0];
      if(found)targets.push(found.id);
      else {
        openApp(appId);
        const created=windowsRef.current.find(w=>w.groupId===selectedGroup.id&&w.appId===appId);
        if(!created)return;
        targets.push(created.id);
      }
    }
    apply(list=>list.map(w=>w.id===targets[0]||w.id===targets[1]
      ?{...w,minimized:false,mode:w.id===targets[0]?'left':'right',z:++z.current}:w));
    viewWindow(targets[1]);
    requestAnimationFrame(requestSync);
  };
  const restorePair=(ids:string[])=>{
    apply(list=>list.map(w=>ids.includes(w.id)?{...w,mode:'normal'}:w));
    requestAnimationFrame(requestSync);
  };
  const guideRows = Math.max(gridMetrics.visibleRows, ...layout.map(item => item.y + item.h));
  const visibleWindows=desktopWindows(windows,selectedGroup.id);
  const activeWindow=visibleWindows.find(w=>w.id===active),visibleCount=visibleWindows.length;
  const front=desktop?[]:visibleWindows;
  const autoDock=work.state?.auto??(!!front.length && front[0].mode!=='normal');
  const dockShown=useDockEdge(autoDock);
  const opposite=front[0]?.mode==='left'?'right':front[0]?.mode==='right'?'left':null;
  const pairBack=opposite?front.find(w=>w.mode===opposite||w.mode==='max'):undefined;
  const left=front.find(w=>w.mode==='left'&&ordinary(w)),right=front.find(w=>w.mode==='right'&&ordinary(w));
  const fitted=left&&right?pairSize(area,ratio,windowDefinition(left).minSize,windowDefinition(right).minSize):ratio;
  const pick=(id:string)=>{if(!windowsRef.current.some(w=>w.id===id)){work.notify('窗口已关闭');return;}activeRef.current=null;activate(id);};
  const pinnedApplications=new Set(preferences.dock?.pinnedAppIds??[]);
  const dockReady=applicationsReady&&preferenceState.ready;
  const dockApps=dockApplicationIds(dockSort.preview??preferences.dock?.pinnedAppIds,windowApplicationIds(windows.filter(w=>!ordinary(w)||w.groupId===selectedGroup.id))).map(id=>{const model=windows.find(item=>item.appId===id);return appDefinition(id,model?.releaseDigest)??(model?windowDefinition(model):undefined);}).filter((app):app is NonNullable<typeof app>=>!!app);
  const openMonitor=()=>{if(apps.some(app=>app.id==='com.ksf.activity-monitor'))openApp('com.ksf.activity-monitor');else openSettings('runtime');};
  const manageApplication=(id:string)=>{
    const store=windowsRef.current.find(model=>model.appId==='com.ksf.app-store');
    if(store){navigate(store.id,{storeTab:'installed',storeApp:id,storeQuery:null});activeRef.current=null;activate(store.id);}
    else openApp('com.ksf.app-store',new URLSearchParams({storeTab:'installed',storeApp:id}).toString());
  };
  // Keep drag state on the desktop surface. A :has() query on the shell
  // would also watch every DOM change inside every application window.
  const destinationsOpen = landing && moves.working.groups.some(group => group.id !== moves.working.activeGroupId);
  return <UIProvider asChild role="shell" config={{theme:material.themeMode,motion:material.motion?'system':'reduced'}} environment={{owner:'workbench',active:true,enabled:true,visible:true,toolbarHost:null,contentHost:null,overlayHost:document.querySelector<HTMLElement>('[data-ksf-global-overlays]'),overlays,capabilities:{frost:CSS.supports('backdrop-filter','blur(1px)'),glass:false}}}><div onPointerDownCapture={material.motion?pressKey:undefined} onContextMenu={event=>{
    const node=event.target as Element;
    if((node!==event.currentTarget && !node.closest('.desktop-surface,[data-ksf-component="desktop-backdrop"]')) ||
      node.closest('.desktop-tile,.desktop-actions,button,input,textarea,[contenteditable=true]') || movingCard)return;
    event.preventDefault();
    setContextPoint({x:event.clientX,y:event.clientY});
  }} className={`os-desktop summit-desktop ${autoDock?'is-dock-auto':''} ${focused&&desktop?'is-focused':''} ${theme} ${material.motion?'':'no-host-motion'} ${editing ? 'is-editing' : ''}`} style={{ ...materialStyle, ...summitMaterial(theme),...objectFinish(material),
      '--desk-top-frost':frost.statusbar, '--desk-dock-frost':frost.dock, '--window-radius': `${iconGlassRadius(desktopIconSize)}px`, '--card-radius': '2px', '--dock-icon-size': `${dockSize}px` } as CSSProperties}>
    {moving&&<MoveWindow work={work} runtime={moving} close={()=>setMoving('')}/>}
    <FrontendRuntimeNotice updateHost={updateHost}/><SessionCloseChoices/>
    <DesktopBackdrop><WorkbenchBackdrop /></DesktopBackdrop>
    <TopBar className="os-statusbar">
      <GlassSurface profile="statusbar" mode="native-frost" scaleBlurByIntensity/>
      <SummitBar controls={<WorkspaceBar work={work} prefs={preferences} area={area} ratio={fitted} motion={material.motion}
        windows={windows} select={selectGroup} pick={pick} editing={editing}/>}
        logo={<SystemMenu open={()=>openSettings()} expanded={settings} anchor={settingsAnchor}/>}
        appMenu={!desktop&&activeWindow&&<ApplicationMenubar key={activeWindow.id} windowId={activeWindow.id} definition={windowDefinition(activeWindow)} menus={menuFor(activeWindow.id)}/>}
        background={<><span className="ksf-update-slot" ref={setUpdateHost}/><BackgroundApps state={backgroundApps} openApp={openApp} monitor={openMonitor}/></>}
        groups={moves.working.groups} group={selectedGroup} layout={editing?draft:selectedGroup.layout}
        pinned={preferences.dock?.pinnedAppIds??[]} windows={windows} area={area} ratios={ratios} active={desktop?undefined:activeWindow}
        desktop={desktop} toggleDesktop={showDesktop} canRestore={desktop&&!!activeWindow}
        editing={editing} focused={focused&&desktop} focus={toggleFocus}
        select={selectGroup} manage={create=>create?setStartNewGroup(true):openSettings('desktop')}
        edit={beginEdit} library={()=>setLibrary(true)}
        preset={applyPreset} openLauncher={openLauncher}
        action={action} pair={arrangePair} restore={restorePair}/>
    </TopBar>
    <DesktopArea className="desktop-surface" label={selectedGroup.name} editing={editing}
      data-destinations={destinationsOpen ? (landing.target ? 'over' : 'open') : undefined}
      onDoubleClick={e=>{if(!editing&&!(e.target as HTMLElement).closest('.desktop-tile,button,input,.desktop-actions'))toggleFocus();}}>
      {editing?<div className="desktop-heading"><div className="desktop-actions">
        <span>拖动调整位置 · 右下角缩放</span>
        <button onClick={()=>setLibrary(true)}>＋ 添加卡片</button>
        <button onClick={()=>{setEditing(false);}}>取消</button>
        <button className="os-primary" onClick={finish}><Check size={14}/>完成</button>
      </div></div>:!['saved','default','loading'].includes(preferenceState.status)&&<span className="desktop-save" role="status">{saved}</span>}
      {shortcutError&&<p role="alert" className="shortcut-error">应用图标尚未同步：{shortcutError}</p>}
      <div className="desktop-grid-scroll"><div ref={grid} className="desktop-grid" style={{ width:gridMetrics.width, '--desktop-icon-size': `${desktopIconSize}px`, '--desktop-tile-inset':'0px', '--desktop-caption-width': `${desktopCaptionWidth}px` } as CSSProperties} onTransitionEnd={event=>{if(event.propertyName==='transform'&&event.target instanceof Element&&event.target.matches('.desktop-tile'))requestSync(event.target);}}>
        {showCardGrid && <div className="desktop-grid-guides" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${gridMetrics.cols}, ${gridMetrics.cell}px)`, gridAutoRows: gridMetrics.row, gap: gridMetrics.gap }}>{Array.from({ length: guideRows * gridMetrics.cols }, (_, i) => <i key={i} />)}</div>}
        {landing&&<LocalGuides {...landing} metrics={gridMetrics}/>}
        <CardGrid width={gridMetrics.width} layout={layout.map(item=>item.kind==='app'?{...item,isResizable:false}:item) as Layout} gridConfig={{ cols: gridMetrics.cols, rowHeight: gridMetrics.row, margin: [gridMetrics.gap, gridMetrics.gap], containerPadding: [0, 0] }} dragConfig={{ enabled: true, handle: '.widget-drag-handle', cancel: 'button,a,input,textarea,select,summary,[role=button]:not(.application-shortcut-launch),[contenteditable=true],[data-no-card-drag]' }} resizeConfig={{ enabled: editing, handles: ['se'] }} compactor={stableDesktopCompactor} onInteractionChange={setMovingCard} onDragStart={beginGrid} onDrag={(next, _, item, placeholder,event) => previewGrid(next, item, placeholder,event)} onResizeStart={beginGrid} onDragStop={(next, _, item, __,event) => finishGrid(next, item,false,event)} onResizeStop={(next, _, item) => { if (editing) finishGrid(next, item, true); }}>
          {layout.map(item => { const app=item.kind==='app'?shortcuts.find(app=>app.id===item.appId):undefined;const def = item.kind==='app'?undefined:widgetDefinition(item.appId??'com.ksf.conversations',item.cardId??item.i), name=app?.name??def?.name??item.name??'应用卡片'; const compact = item.w === 1 || item.h === 1;
          const {width:cardWidth,height:cardHeight,insetX,insetY}=cardGeometry(item,gridMetrics);
          return <section key={item.i}
            style={insetX||insetY?{'--card-inset-x':insetX+'px','--card-inset-y':insetY+'px'} as CSSProperties:undefined}
            onContextMenu={item.kind==='app'?undefined:event=>showCardMenu(item.i,event)}
            onKeyDown={item.kind==='app'?undefined:event=>{
              if(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10'))showCardMenu(item.i,event);
            }}
            className={`desktop-tile ${item.kind==='app'?'is-application':isClock(item)?'is-clock':''}`} aria-label={name} data-grid-dragging={landing?.item.i===item.i||undefined} data-card-instance={item.i} data-card-app={item.appId} data-card-type={item.kind==='app'?'app':item.cardId} data-grid-size={`${item.w}×${item.h}`}>
            {item.kind==='app'?<ApplicationShortcut appId={item.appId!} name={name} manifest={app?.release?.manifest} enabled={!!app?.enabled} editing={editing} open={()=>openApp(item.appId!)} remove={()=>setDraft(list=>list.filter(card=>card.i!==item.i))} editKey={event=>editKey(item.i,event)}/>:isClock(item)?
              <ClockCard openApp={openApp} settingsOpen={clockSettings===item.i} closeSettings={()=>setClockSettings(null)} motion={material.motion} editing={editing} lower={item.y>0} config={item.config} remove={changeClock}
                editKey={event=>editKey(item.i,event)} configure={value=>configureCard(item.i,value)}/>:<>
            <DesktopCard name={name} editing={editing} radius={Math.round(Math.min(16,Math.max(10,desktopIconSize*.28)))} onKeyDown={event=>{if(editing&&event.target===event.currentTarget)editKey(item.i,event);}}><div inert={editing} className={`widget-content ${compact ? 'is-compact' : ''}`}>{def?<ExternalApplication release={def.release} openApp={openApp} onDiagnostics={openDiagnostics} card={{entry:def.entry,cardId:def.cardId,instanceId:`${encodeURIComponent(preferences.activeGroupId)}/${encodeURIComponent(item.i)}`,compact,visible:!editing,onActivate:()=>{activeRef.current=null;setActive(null);},width:cardWidth,height:cardHeight,config:item.config??{},onConfigChange:value=>configureCard(item.i,value)}}/>:!applicationsReady?<div className="app-loading" role="status">正在读取{item.name??'卡片'}…</div>:<div className="app-platform-error"><p>{name}所属应用未安装、已停用或暂不可用。</p><button onClick={()=>openApp('com.ksf.app-store')}>前往应用商店</button></div>}</div>
              {editing && <><span className="widget-size">{item.w}×{item.h}</span><div className="widget-edit-tools"><button aria-label={`移除${name}卡片`} onClick={() => setDraft(list => list.filter(w => w.i !== item.i))}><X size={14} /></button></div></>}
            </DesktopCard><div className="widget-caption widget-drag-handle" title={name}><span>{name}</span></div></>}
          </section>; })}
        </CardGrid>{!layout.length && <div className="desktop-empty"><LayoutGrid size={30} /><p>桌面由你安排</p><button onClick={() => setLibrary(true)}>从卡片库添加卡片</button></div>}
      </div></div>
      <DesktopCardEffects grid={grid} paused={editing||movingCard} motion={material.motion} layoutKey={preferences.activeGroupId+layout.map(item=>item.i).join('|')}/>
    </DesktopArea>
    {landing&&<DropTargets host={destinations} landing={landing} prefs={moves.working}/>}
    {!movingCard&&!contextPoint&&moves.notice}
    {contextPoint&&(!cardTarget||contextCard)&&<DesktopContext x={contextPoint.x} y={contextPoint.y}
      card={contextCard&&cardTarget?{
        anchor:cardTarget.anchor,
        settings:isClock(contextCard)?()=>setClockSettings(contextCard.i):undefined,
        openApp:contextApp?()=>openApp(contextApp):undefined,
        remove:()=>moves.removeCard(contextCard.i)
      }:undefined}
      close={closeContext} undo={moves.undo} editing={editing}
      edit={beginEdit} library={()=>setLibrary(true)} wallpaper={()=>openSettings('appearance')}/>}
    <div ref={windowArea} className="os-window-area">{windows.map(model => <AppFrame key={model.id} draft={dividerDraft?.get(model.id)} place={place} menus={menuFor(model.id)} model={fitted===null&&model.groupId===selectedGroup.id&&(model.mode==="left"||model.mode==="right")?{...model,mode:"normal"}:model} active={activeWindow?.id===model.id&&!desktop} hidden={desktop||model.groupId!==selectedGroup.id} area={area} ratio={model.groupId===selectedGroup.id?fitted??ratio:ratios.get(model.groupId)??.5} activate={activate} change={change} close={close} action={action} navigate={navigate} diagnostics={openDiagnostics} openApp={openApp} />)}
      {!arrangement&&front.length>=2&&<SnapDividers lines={gridDividers(front,area)}
        owner={activeWindow?.id??front[0].id} preview={previewDivider} commit={commitDivider}/>}
      {fitted!==null&&pairBack?.mode===opposite&&pairBack&&<SplitHandle area={area} ratio={fitted} change={setRatio} owner={front[0].id} layer={front[0].z}/>}
    </div>
    {arrangement&&windowArea.current&&arrangement.groupId===selectedGroup.id&&!desktop&&
      <SnapAssistant arrangement={arrangement} windows={windows} host={windowArea.current} fill={fill} close={()=>arrange(null)}/>}
    <DockHints motion={material.motion}><Taskbar className={'os-dock'+(dockShown||launcher||dockSort.dragging?' is-revealed':'')} aria-label="桌面任务栏"><GlassSurface profile="dock" mode="native-frost" scaleBlurByIntensity/><div className="taskbar-center dock-presence-center"><DockLauncherButton anchor={launcherAnchor} open={launcher} toggle={()=>setLauncher(value=>!value)}><DockLauncherIcon/></DockLauncherButton><DockDivider key={String(dockReady)} visible={!!dockApps.length} motion={material.motion}/><div ref={dockSort.rail} className={"dock-applications dock-presence-rail"+(!dockApps.length?" is-empty":"")+(!material.motion?" is-static":"")+(dockSort.dragging?" is-sorting":"")} aria-label="固定与运行中的应用" onPointerDown={dockSort.pointerDown} onClickCapture={dockSort.clickCapture} onDragStart={event=>event.preventDefault()}><AnimatePresence key={String(dockReady)} initial={false}>{dockApps.map((app,index) => {
      const items = windows.filter(w => w.appId === app.id).sort((a,b) => Number(b.groupId===selectedGroup.id)-Number(a.groupId===selectedGroup.id)||b.z-a.z), target = activeWindow?.appId === app.id ? activeWindow : items.find(w=>w.groupId===selectedGroup.id||!ordinary(w));
      return <DockIconSlot key={app.id} size={dockSize} trailing={index<dockApps.length-1} motion={material.motion}><DockApp appId={app.id} background={!backgroundApps.error&&backgroundApps.running.some(bg=>bg.id===app.id)} dragging={dockSort.dragging===app.id} settling={dockSort.settling===app.id} move={direction=>moveDockPin(app.id,direction)} name={app.name} picker={items.length?<WindowPicker work={work} active={active} area={area} ratio={fitted} windows={windows} items={items} pick={pick}/>:null} count={items.filter(w=>w.groupId===selectedGroup.id||!ordinary(w)).length} pinned={pinnedApplications.has(app.id)} active={!desktop && activeWindow?.appId === app.id && !activeWindow.minimized} icon={<DockApplicationIcon appId={app.id} manifest={app.release?.manifest}/>} onOpen={()=>openApp(app.id)} onPin={()=>changeDockPin(app.id,!pinnedApplications.has(app.id),true)} onClose={target?()=>{void close(target.id);}:undefined} windowActions={items.length?<>

        <button role="menuitem" disabled={!app.multiInstance} onClick={() => { openApp(app.id,'',true); }}><Plus size={15} />{items.length?'新开'+app.name+'窗口':'打开'+app.name}</button>
        <DockWindowList items={items.map(w=>({id:w.id,select:()=>{activeRef.current=null;activate(w.id);},content:<><app.icon size={15}/><span>{w.object?.title??windowTitle(w.appId,w.search)}{w.groupId!==selectedGroup.id?' · '+preferences.groups.find(g=>g.id===w.groupId)?.name:''}{w.minimized?' · 已最小化':''}<WindowDetail detail={w.object?.detail} search={w.search} fallback={app.name}/></span></>}))}/>
        {target && <><div className="dock-window-target">{target.object?.title??windowTitle(target.appId,target.search)}</div><button role="menuitem" onClick={() => action(target.id, 'left')}><ArrowLeft size={15} />排列到左半屏</button><button role="menuitem" onClick={() => action(target.id, 'right')}><ArrowRight size={15} />排列到右半屏</button><button role="menuitem" onClick={() => action(target.id, 'compare')}><Columns2 size={15} />新开对照窗口</button><button role="menuitem" onClick={() => action(target.id, 'keyboard')}><Move size={15} />移动与调整大小</button><button role="menuitem" onClick={() => action(target.id, 'max')}><Maximize2 size={15} />{target.mode === 'max' ? '还原窗口' : '最大化窗口'}</button><button role="menuitem" onClick={() => action(target.id, 'min')}><Minus size={15} />最小化窗口</button></>}
        {items.length>0&&visibleCount >= 2 && <button role="menuitem" onClick={() => { const pair = visibleWindows.slice(0,2); change(pair[1].id, { mode: 'left' }); change(pair[0].id, { mode: 'right' }); setDesktop(false); }}><Columns2 size={15} />最近两窗并排</button>}
      </>:undefined}/></DockIconSlot>;
    })}</AnimatePresence></div></div><div className="taskbar-tools">
        <DockDesktopButton desktop={desktop} canRestore={desktop&&!!activeWindow} toggle={showDesktop}/></div></Taskbar></DockHints>
    <ApplicationLauncher open={launcher} onOpenChange={setLauncher} anchor={launcherAnchor} applications={shortcuts} openApp={openApp} manage={manageApplication} addedApplications={new Set((editing?draft:selectedGroup.layout).filter(item=>item.kind==='app').map(item=>item.appId!))} addApplication={addApplication} pinnedApplications={pinnedApplications} pinApplication={changeDockPin}/>
    <PairingNotifications/>
    {startNewGroup&&<DesktopNameDialog editor={{name:''}} value={preferences} change={persist} editing={editing} close={()=>setStartNewGroup(false)}/>}
    {settingsVisited&&<SettingsWindow navigationGuard={settingsNavigation} onDocumentation={apps.some(app=>app.id==='com.ksf.documentation')?()=>{setSettings(false);openApp('com.ksf.documentation');}:undefined} open={settings} onOpenChange={setSettings} tab={settingsTab} select={setSettingsTab} anchor={settingsAnchor}
      dock={<DockSizeSettings size={dockSize} change={changeDockSize} auto={work.state?.auto} setAuto={value=>work.preference('auto',value)}/>}
      desktop={<GroupManager key={groupEditorKey} value={preferences} change={next => { if (!editing) persist(next); }} select={selectGroup} editing={editing} />}
      diagnostics={<DesktopDiagnostics/>} />}
    <SettingsDialog open={!!pendingGroup} onClose={()=>setPendingGroup(null)} title="切换桌面" description="当前桌面的卡片布局尚未保存。" centered closeOnOutside={false} footer={<><SettingsButton onClick={()=>setPendingGroup(null)}>继续编辑</SettingsButton><SettingsButton tone="danger" onClick={()=>resolveGroup(false)}>放弃并切换</SettingsButton><SettingsButton variant="solid" tone="primary" onClick={()=>resolveGroup(true)}>保存并切换</SettingsButton></>}><p>保存当前布局后切换到“{preferences.groups.find(group=>group.id===pendingGroup)?.name}”？</p></SettingsDialog>
    <CardLibrary open={library} desktop={selectedGroup.name} layout={editing?draft:selectedGroup.layout}
      widgets={widgets} editing={editing} status={preferenceState.status} onClose={()=>setLibrary(false)}
      onEdit={beginEdit} onAdd={addWidget} onAddClock={changeClock}/>
    <Sheet open={!!keyboardWindow} onOpenChange={value => { if (!value) setKeyboard(null); }} title="移动与调整窗口" solid>{keyboardWindow && keyboardBounds && <><p>使用输入框或方向键微调。窗口将限制在桌面可用范围内。</p><div className="window-coordinate-form">{(['x', 'y', 'width', 'height'] as const).map(key => <label key={key}>{{ x: '水平位置', y: '垂直位置', width: '宽度', height: '高度' }[key]}<input type="number" step={8} value={Math.round(keyboardBounds[key])} onChange={e => { const bounds = fitBounds({ ...keyboardBounds, [key]: Number(e.target.value) }, area, windowDefinition(keyboardWindow).minSize); change(keyboardWindow.id, { bounds, normal: bounds, mode: 'normal' }); requestAnimationFrame(requestSync); }} /></label>)}</div></>}</Sheet>
  </div></UIProvider>;
}
