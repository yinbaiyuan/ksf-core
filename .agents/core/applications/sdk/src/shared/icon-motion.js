// Shared by the authoring tools and the renderer. Treat installed manifests
// as data even if the package was produced without the SDK.
const fields=(obj,keys)=>obj!==null && typeof obj==='object' && !Array.isArray(obj)
  && Object.keys(obj).every(key=>keys.includes(key));
const inRange=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
const point=p=>Array.isArray(p)&&p.length===2&&p.every(n=>inRange(n,0,144));
const color=s=>typeof s==='string'&&/^#[a-f\d]{6}([a-f\d]{2})?$/i.test(s);
const arity=new Map([['M',2],['L',2],['Q',4],['C',6],['Z',0]]);
function validPath(d){
  if(typeof d!=='string'||d.length>512||!d.startsWith('M'))return false;
  const tokens=d.split(/\s+/);
  for(let i=0;i<tokens.length;){
    const count=arity.get(tokens[i++]);
    if(count===undefined)return false;
    for(let n=0;n<count;n++){
      const t=tokens[i++];
      if(!/^-?\d+(?:\.\d+)?$/.test(t)||!inRange(Number(t),-144,288))return false;
    }
  }
  return tokens.length>3;
}
function track(t,extra=[],draw=false){
  return fields(t,['pivot','frames',...extra])&&(t.pivot===undefined||point(t.pivot))
    &&Array.isArray(t.frames)&&inRange(t.frames.length,2,8)
    &&t.frames.every(f=>fields(f,['x','y','rotate','scale','opacity',...(draw?['draw']:[])])
      &&(f.x===undefined||inRange(f.x,-72,72))&&(f.y===undefined||inRange(f.y,-72,72))
      &&(f.rotate===undefined||inRange(f.rotate,-360,360))&&(f.scale===undefined||inRange(f.scale,.1,1.5))
      &&(f.opacity===undefined||inRange(f.opacity,0,1))&&(f.draw===undefined||inRange(f.draw,0,1)));
}
export function validIconMotion(value){
  if(!fields(value,['version','duration','artwork','body','piece','paths'])||value.version!==1
    ||!inRange(value.duration,240,960)||(value.artwork!==undefined&&value.artwork!=='package'))return false;
  const {body,piece,paths=[]}=value;
  if(body!==undefined&&!track(body))return false;
  if(piece!==undefined&&!(track(piece,['polygon'])&&Array.isArray(piece.polygon)
    &&inRange(piece.polygon.length,3,24)&&piece.polygon.every(point)))return false;
  return Array.isArray(paths)&&paths.length<=8&&!!(body||piece||paths.length)
    &&paths.every(p=>track(p,['d','stroke','width','fill','trail'],true)&&validPath(p.d)
      &&(p.trail===undefined||p.stroke!==undefined&&p.fill===undefined&&inRange(p.trail,.04,1))
      &&(p.stroke===undefined?color(p.fill)&&p.width===undefined:color(p.stroke)&&inRange(p.width,1,20))
      &&(p.fill===undefined||color(p.fill)))&&JSON.stringify(value).length<=4096;
}
export function checkIconMotion(value){
  if(value!==undefined&&value!==false&&!validIconMotion(value))
    throw Object.assign(new Error('iconMotion 格式无效，请检查版本、时长、关键帧、路径和颜色。'),{code:'APP_ICON_MOTION_INVALID'});
}
