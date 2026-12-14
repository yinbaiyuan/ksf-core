export interface ApplicationEntry {entry:string;styles?:string[]}
export interface ApplicationCard extends ApplicationEntry {id:string;name:string;description:string;icon?:string;defaultSize:{w:number;h:number};minSize:{w:number;h:number}}
export interface ApplicationManifest {
  
  schemaVersion:1;minCoreVersion:string;dataStores:{name:string;scope:'user'|'runtime';schemaVersion:number;migrateFrom:number[]}[];id:string;name:string;version:string;description:string;author?:string;icon?:string;iconMotion?:import('../../../../applications/sdk/src/shared/icon-motion.js').IconMotion|false;sdkVersion:1;sdkApiVersion?:string;builtWithSdkVersion?:string;
  window?:(ApplicationEntry&{multiInstance?:boolean;defaultSize?:{width:number;height:number};minSize?:{width:number;height:number}});cards?:ApplicationCard[];
  backend?:{runtime:string;entry:string;lifecycle:'on-demand'|'resident'};permissions:string[];target?:string;nodeAbi?:string;
  cli?:{contractVersion:1;entry:string;documentation:string;commands:{id:string;description?:string;inputSchema?:string;outputSchema?:string}[]};
  multiInstance?:boolean;defaultSize?:{width:number;height:number};minSize?:{width:number;height:number};
}
export const mainWindow=(manifest:ApplicationManifest)=>manifest.window;
export interface AppSource { id: string; name: string; url: string; enabled: boolean; locked?: boolean; default?: boolean }
export interface AppRelease { listing?:StoreListing;manifest: ApplicationManifest; digest: string; source: Pick<AppSource, 'id' | 'name' | 'url'>; installedAt: string;localBuild?:{number:number} }
export interface InstalledApplication { id: string; installationId?:string;legacyIds?:string[]; active: AppRelease; distribution?:'core'|'source'; installationType?:'local'|'source'|'builtin'; local?:{appDirectory?:string;project?:string;repository?:string;sequence:number;listing?:StoreListing}; previous?: AppRelease | null; pending?: AppRelease | null; enabled: boolean; running: number; assetBase: string }
export interface IconLayers {status:'processing'|'ready'|'fallback';sourceDigest:string;processorVersion:string;recipeVersion?:string;releaseDigest?:string;foreground?:{url:string;sha256:string};background?:{colors:[string,string];angle:number};reason?:string;invalid?:boolean}
export interface ApplicationSnapshot { iconLayers?:Record<string,IconLayers>; sdkCompatibility?:{version:string;minCompatibleVersion:string};coreVersion?:string; revision: number; sources: AppSource[]; installed: InstalledApplication[]; instances: { id: string; appId: string; status: string; kind?:string;pageId?:string; error?: string }[] }
export interface StoreEntry { manifest: ApplicationManifest; package: { url: string; size: number; sha256: string }; source: AppSource; directory?:DirectoryFreshness; listing?:StoreListing; incompatibility: string | null;dataCompatibility?:{compatible:boolean;canPrepare:boolean;stores:{name:string;scope:string;schemaVersion:number|null;targetVersion:number;state:string}[];errors:{code:string;message:string}[]} }
export interface StoreImage {url:string;sha256:string;size:number;alt?:string}
export interface StoreListing {subtitle?:string;description?:string;releaseNotes?:string;icon?:StoreImage;screenshots?:StoreImage[]}
export interface StoreApplication {withdrawalNotice?:string;migrationFrom?:string;distribution?:'core'|'source';summary?:boolean;appId:string;display:{manifest:ApplicationManifest;source:Pick<AppSource,'id'|'name'|'url'|'default'>;listing?:StoreListing};candidate:StoreEntry|null;latestPublishedVersion:string|null;unavailableReason:string|null}
export interface DirectoryFreshness {kind:'live'|'cache'|'baseline';checkedAt:string|null;latestConfirmed:boolean;error?:string}
export interface StoreCatalog { revision?:string;nextCursor?:string|null;sdkCompatibility?:{version:string;minCompatibleVersion:string};coreVersion?:string; directories?:Record<string,DirectoryFreshness>; apps: StoreEntry[];applications:StoreApplication[]; errors: { sourceId: string; name: string; message: string }[] }
export const permissionName = (value: string) => ({'data.export':'导出本应用保存的材料和成果','runtime.read':'查看当前实例的受管任务、进程资源、日志与诊断','runtime.manage':'停止或重启当前实例的任务、应用后台与主服务', ai:'使用工作台统一 AI 服务',shell: '运行本机 Shell 和程序', filesystem: '以当前用户权限访问本机文件', network: '访问网络',background:'工作台启动后无窗口运行应用后台入口', environment:'继承宿主进程环境（含 Git / SSH 认证与代理设置）' }[value] ?? value);
export function releaseKey(id: string, digest?: string) { return digest ? `${id}@${digest}` : id; }

/** Only a surface that has not acquired a lease may recover from a stale registry digest. */
export function replacementRelease(snapshot:ApplicationSnapshot,appId:string,digest:string,kind:'window'|'card',cardId?:string){const app=snapshot.installed.find(item=>item.id===appId&&item.enabled);if(!app||app.active.digest===digest)return;const entry=kind==='window'?mainWindow(app.active.manifest):app.active.manifest.cards?.find(card=>card.id===cardId);return entry?app.active:undefined;}
