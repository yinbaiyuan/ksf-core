/** Small, durable editor history. Saved business actions have their own shared history. */
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function editDraftHistory(previous,next,{group=null,at=Date.now(),resetHistory=false}={}){
 if(!next)return null;
 // An unchanged blur after a save must not preempt the next business undo.
 if(resetHistory||(!previous&&equal(next.base,next.value)))return resetDraftHistory(next);
 if(previous&&equal(previous.value,next.value))return {...next,history:previous.history};
 const h=previous?.history||{past:[],future:[]},base=previous?.value??next.base,merge=group&&h.group===group&&at-h.at<600;
 return {...next,history:{past:(merge?h.past:[...h.past,structuredClone(base)]).slice(-100),future:[],group,at}};
}
export function travelDraft(draft,direction){const h=draft?.history;if(!h)return null;const from=direction==='undo'?'past':'future',to=direction==='undo'?'future':'past';if(!h[from]?.length)return null;return {...draft,value:structuredClone(h[from].at(-1)),history:{past:[...h.past],future:[...h.future],[from]:h[from].slice(0,-1),[to]:[...h[to],structuredClone(draft.value)].slice(-100),group:null,at:Date.now()}};}
export function resetDraftHistory(draft){if(!draft)return draft;const {history,...value}=draft;return value;}
/** An empty modal editor must never send undo into a draft behind that modal. */
export function draftHistorySelection(drafts,registered,exclusive,active,direction){const top=exclusive.at(-1),allowed=top?[top]:registered,keys=[...new Set([active,...[...allowed].reverse()])].filter(key=>key&&allowed.includes(key)),field=direction==='undo'?'past':'future';return {key:keys.find(key=>drafts[key]?.history?.[field]?.length)||null,blocked:!!top};}
