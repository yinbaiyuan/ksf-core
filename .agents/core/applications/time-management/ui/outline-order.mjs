/** Perspective priority is derived; never rewrite the object's manual order. */
export function outlineOrder(items,preserveInput=false){return preserveInput?[...items]:[...items].sort((a,b)=>a.order-b.order);}
