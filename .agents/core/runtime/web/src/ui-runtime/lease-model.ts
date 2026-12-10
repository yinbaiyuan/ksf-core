export interface FrontendLease {clientId:string;releaseId:string;expiresAt:number}
type LeaseInput={action:'heartbeat';clientId:string}|{action:'retain';releaseId:string};
type LeaseRequest=(input:LeaseInput)=>Promise<FrontendLease>;

/** A timeout ends the GC reference, not the document. Retain rechecks the original snapshot and host. */
export async function renewFrontendLease(releaseId:string,lease:FrontendLease|null,request:LeaseRequest):Promise<FrontendLease>{
  if(lease)try{return await request({action:'heartbeat',clientId:lease.clientId});}
  catch(error){if((error as {code?:string}).code!=='UI_CLIENT_EXPIRED')throw error;}
  return request({action:'retain',releaseId});
}

export function requiresFrontendReload(code:string|undefined){
  return ['UI_CLIENT_EXPIRED','UI_CLIENT_INVALID','UI_FRONTEND_UNKNOWN','UI_FRONTEND_INTEGRITY','WEB_BUILD_INVALID','UI_CORE_INCOMPATIBLE','UI_WORKBENCH_INCOMPATIBLE','WEB_NOT_FOUND','WEB_METHOD_NOT_ALLOWED'].includes(code??'');
}
