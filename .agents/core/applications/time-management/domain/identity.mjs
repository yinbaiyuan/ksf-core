/** One explicitly authorized identity handoff; no aliases between live applications. */
export const APPLICATION_ID='com.yinbaiyuan.time-management';
export const PREVIOUS_APPLICATION_ID='com.yinbaiyuan.time-management-next';
export const IDENTITY_ARCHIVE='机器/身份交接.json';
export const IDENTITY_ALIASES='机器/旧Demo引用.json';
export const IDENTITY_SESSION='机器/身份交接会话.json';
export function identityAlias(repo,kind,id){return repo.store.json(IDENTITY_ALIASES)?.[kind]?.[id]||id;}
export function identitySession(repo){return repo.store.json(IDENTITY_SESSION);}
