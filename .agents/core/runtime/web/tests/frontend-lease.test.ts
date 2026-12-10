import test from 'node:test';
import assert from 'node:assert/strict';
import {renewFrontendLease,requiresFrontendReload} from '../src/ui-runtime/lease-model.ts';

const releaseId='a'.repeat(64),lease={clientId:'old-document',releaseId,expiresAt:90000};
const problem=(code:string)=>Object.assign(Error(code),{code});

test('a live document renews its existing reference without retaining another snapshot',async()=>{
  const calls:unknown[]=[],renewed={...lease,expiresAt:180000};
  assert.equal(await renewFrontendLease(releaseId,lease,async input=>{calls.push(input);return renewed;}),renewed);
  assert.deepEqual(calls,[{action:'heartbeat',clientId:lease.clientId}]);
});
test('an expired or collected reference is reacquired for the original document without upgrading or reloading it',async()=>{
  const calls:unknown[]=[],recovered={...lease,clientId:'recovered-document',expiresAt:180000};
  const result=await renewFrontendLease(releaseId,lease,async input=>{calls.push(input);if(input.action==='heartbeat')throw problem('UI_CLIENT_EXPIRED');return recovered;});
  assert.equal(result,recovered);assert.equal(result.releaseId,lease.releaseId);
  assert.deepEqual(calls,[{action:'heartbeat',clientId:lease.clientId},{action:'retain',releaseId}]);
});
test('initial document retention uses the document release',async()=>{
  const calls:unknown[]=[];assert.equal(await renewFrontendLease(releaseId,null,async input=>{calls.push(input);return lease;}),lease);
  assert.deepEqual(calls,[{action:'retain',releaseId}]);
});
test('temporary failures propagate for retry without creating new references or requiring reload',async()=>{
  for(const code of ['NETWORK_ERROR','UI_FRONTEND_BUSY']){
    let calls=0;await assert.rejects(renewFrontendLease(releaseId,lease,async()=>{calls++;throw problem(code);}),{code});
    assert.equal(calls,1);assert.equal(requiresFrontendReload(code),false);
  }
});
test('missing, damaged or incompatible original snapshots still require safe reload after recovery is refused',async()=>{
  for(const code of ['UI_FRONTEND_UNKNOWN','UI_FRONTEND_INTEGRITY','WEB_BUILD_INVALID','UI_CORE_INCOMPATIBLE','UI_WORKBENCH_INCOMPATIBLE']){
    let calls=0;await assert.rejects(renewFrontendLease(releaseId,lease,async input=>{calls++;throw problem(input.action==='heartbeat'?'UI_CLIENT_EXPIRED':code);}),{code});
    assert.equal(calls,2);assert.equal(requiresFrontendReload(code),true);
  }
});
