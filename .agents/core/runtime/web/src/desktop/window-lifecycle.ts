export const mountedWindows=new Map<string,'starting'|'ready'|'failed'>();
export async function waitForMount(id:string){
 const until=Date.now()+15000;
 do {
  const state=mountedWindows.get(id);
  if(state==='ready'||state==='failed')return state;
  await new Promise(resolve=>setTimeout(resolve,60));
 }while(Date.now()<until);
 return 'unknown';
}
