import {useId} from 'react';

/** The original two summits, optically adjusted for a 24px porcelain key.
 * The sunrise and the ridge are independent of the fixed silhouette. */
export function SummitWordmark() {
  const id=useId();
  return <span className="ksf-logo" aria-hidden="true">
    <svg className="ksf-mark" width="18" height="18" viewBox="0 0 24 24" fill="none">
      <defs>
        <linearGradient id={id} x2=".32" y2="1">
          <stop stopColor="#4286ff"/><stop offset=".64" stopColor="#1d52c0"/><stop offset="1" stopColor="#11347e"/>
        </linearGradient>
      </defs>
      <circle className="summit-daybreak" cx="5.9" cy="6.1" r="2.4" fill="#ff912f"/>
      <path d="M1 20 7.6 8.8l3.2 4.4L16.7 3 23 20Z" fill={`url(#${id})`} stroke="#183d93" strokeWidth=".7" strokeLinejoin="round"/>
      <path d="m7.7 9 3.1 4.2-3.9 6.6H2z" fill="#528df7"/>
      <path d="m7.7 9-1.5 6.3 1.7-1.4 1.3 1.8 1.1-1.8zm8.9-5.3-3.7 10.8 2.8-2.3 1.3 1.7 1.4-2.6 1.6 1.2z" fill="#f7fbff"/>
      <path d="m16.7 3.8-.4 8.7 1.1-1.2 2.6 2.1z" fill="#94bbff"/>
      <path d="M2 19.7q8-3.8 19.6-2L22.4 20H2Z" fill="#143680" opacity=".58"/>
      <path className="summit-ridge-light" d="m1.5 19.7 6-10.3 3.3 4.3 5.8-10 5.8 15.8" stroke="#ffb64b" strokeWidth="1.25" strokeLinecap="round" pathLength="1"/>
    </svg>
    <strong>KSF</strong>
  </span>;
}

type Art='arrange'|'add'|'manage'|'appearance';
/** Object parts move inside a common optical box. Avoid additional icon tiles. */
export function CommandArt({name}:{name:Art}) {
  const id=useId();
  const paint=(key:string)=>`url(#${id}-${key})`;
  const blue=paint('blue'),paper=paint('paper'),warm=paint('warm'),ink='#244172';
  const pigment=(key:string,a:string,b:string,c:string)=>
    <linearGradient id={id+'-'+key} x1=".22" y1="0" x2=".45" y2="1">
      <stop stopColor={a}/><stop offset=".44" stopColor={b}/><stop offset="1" stopColor={c}/>
    </linearGradient>;
  return <svg className={'summit-art art-'+name} aria-hidden="true" width="24" height="24" viewBox="0 0 32 32" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <defs>
      {pigment('blue','#80bcff','#397df4','#194399')}
      {pigment('paper','#fff','#f4f8ff','#bdcde6')}
      {pigment('warm','#ffe499','#ffab35','#dc591b')}
      {name==='add'&&pigment('mint','#59ecbe','#1cbb89','#007657')}
    </defs>
    {name==='arrange'&&<>
      <g transform="rotate(-8 14 16)">
        <rect x="4" y="5" width="20" height="23" rx="3" fill={blue} stroke="#17488e"/>
        <path d="M6 6h15v19H6z" fill={paper} stroke="#b3c6e3"/>
        <path d="M9 10h9m-9 4h7m-7 4h4" stroke="#879cb9" strokeWidth="1.45"/>
        <path className="ink-line" d="M9 22q2-3 3-.8t4-.2" pathLength="1" stroke="#1853c4" strokeWidth="1.55"/>
      </g>
      <g className="art-part"><g transform="rotate(40 22 13)">
        <path d="M19 3h6v17l-3 5-3-5Z" fill="#ffe5ad" stroke="#aa6827" strokeWidth=".9"/>
        <path d="M19 3h6v16h-6z" fill={warm}/><path d="M20.4 6v12" stroke="#ffe99c" strokeWidth="1.5"/>
        <path d="M19 4q0-2 2-2h2q2 0 2 2v2h-6z" fill="#e76049"/><path d="M19 6h6" stroke="#fff" strokeWidth="1.8"/>
        <path d="m20.4 22 1.6 3 1.7-3Z" fill={ink}/>
      </g></g>
    </>}
    {name==='add'&&<>
      <rect className="art-part" x="5" y="4" width="22" height="19" rx="3" fill={blue} stroke="#2852ae" transform="rotate(-9 16 14)"/>
      <rect x="3" y="9" width="23" height="18" rx="3.5" fill={paper} stroke="#8399b6"/>
      <path d="M6 10h17" stroke="white"/><rect x="6" y="13" width="6" height="8" rx="1" fill={blue}/>
      <path d="M15 14h7m-7 4h3" stroke="#849bbb" strokeWidth="1.6"/>
      <circle cx="23.2" cy="22.7" r="7.2" fill={paint('mint')} stroke="#027f61" strokeWidth=".8"/>
      <path d="M19.7 22.7h7m-3.5-3.5v7" stroke="white" strokeWidth="2.15"/>
    </>}
    {name==='manage'&&<>
      <path d="M14 20h4l1 6 5 1v1H8v-1l5-1z" fill={paper} stroke="#7387a1"/>
      <rect x="2" y="5" width="28" height="18" rx="3" fill={paper} stroke="#526589"/>
      <rect x="3.8" y="6.8" width="24.4" height="14" rx="1.4" fill={blue}/>
      <circle cx="22.8" cy="10.6" r="2.3" fill="#ffbe54"/>
      <path d="m4 19 7-8 6 6 3-3 8 6.5H4z" fill="#caeafa"/>
      <path d="m7 16 4-5 4 4-3.3-1-1 1.6-.8-1Z" fill="white"/>
      <g className="art-part"><path d="M22 19h6v8h-6z" fill="#fff"/>
        <path d="M25 16v12M19 22h12M21 18l8 8m0-8-8 8" stroke="#315180" strokeWidth="2.8"/>
        <circle cx="25" cy="22" r="4.6" fill="#c1d3ec" stroke="#315180"/><circle cx="25" cy="22" r="2" fill="#315180"/>
      </g>
    </>}
    {name==='appearance'&&<>
      <path d="M16 4C2 4-3 22 11 27q10 3 8-4c-1-3 1-4 5-4 9 0 4-15-8-15Z" fill={warm} stroke="#c17326"/>
      <circle cx="9" cy="12" r="2.7" fill={blue}/><circle cx="15.5" cy="9.3" r="2.6" fill="#f54646"/>
      <circle cx="7.7" cy="18.5" r="2.6" fill="#109d75"/><circle cx="13" cy="23" r="2.6" fill="#fffcf1"/>
      <g className="art-part"><path d="M19 19 27 5q3-5 3 0l-8 16Z" fill={blue} stroke="#244d9b"/>
        <path d="m19 19 3.4 2-2.1 3-3.3-2z" fill={paper} stroke="#637c9d"/>
        <path d="M17 22c-4 1-1 4-5 7q8 0 8.2-5Z" fill={ink}/>
      </g>
    </>}
  </svg>;
}
