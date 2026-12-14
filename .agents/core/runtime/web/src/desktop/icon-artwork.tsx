import {useEffect,useRef,type ReactNode} from 'react';
import type {IconMotion,IconTrack} from '../../../../applications/sdk/src/shared/icon-motion.js';
import {attachIconMotion,percent} from './icon-motion';
import {useMaterial} from '../components/material-provider';
import './icon-artwork.css';

const origin=(track?:IconTrack)=>track?.pivot?.map(percent).join(' ')??'50% 50%';

export function IconArtwork({motion,children}:{motion:IconMotion;children:ReactNode}){
  const ref=useRef<HTMLSpanElement>(null);
  const enabled=useMaterial().settings.motion;
  useEffect(()=>{
    if(enabled&&ref.current)return attachIconMotion(ref.current,motion);
  },[motion,enabled]);
  const polygon=motion.piece?.polygon.map(p=>p.map(percent).join(' '));
  return <span ref={ref} className="summit-object icon-artwork" data-icon-motion={motion.version}>
    <span className="icon-body" style={{transformOrigin:origin(motion.body)}}>
      {polygon?<><span className="icon-base" style={{clipPath:'polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,'+polygon.join(',')+','+polygon[0]+')'}}>{children}</span>
        <span className="icon-piece" style={{clipPath:'polygon('+polygon.join(',')+')',transformOrigin:origin(motion.piece)}}>{children}</span></>:children}
      {motion.paths?.length?<svg className="icon-traces" viewBox="0 0 144 144" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {motion.paths.map((path,i)=><path key={i} data-track={i} d={path.d} fill={path.fill} stroke={path.stroke} strokeWidth={path.width}
          pathLength="1" strokeDasharray={path.trail ? path.trail+" 2" : "1"} style={{transformOrigin:origin(path)}}/>)}
      </svg>:null}
    </span>
  </span>;
}
