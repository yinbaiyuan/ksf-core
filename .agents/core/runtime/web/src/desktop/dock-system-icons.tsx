import {useId, type ReactNode} from 'react';

// All artwork uses a 64-unit canvas. Keep the keys and screen contents
// independently movable without changing the Dock's hit areas.
function Glaze({id,colors}:{id:string;colors:string[]}) {
  return <linearGradient id={id} x2="0" y2="1">
    {colors.map((color,i)=><stop key={i} offset={i/(colors.length-1)} stopColor={color}/>)}
  </linearGradient>;
}

function AppKey({x,y,colors,children}:{x:number;y:number;colors:[string,string,string,string];children:ReactNode}) {
  const id=useId();
  return <g transform={`translate(${x} ${y})`}>
    <Glaze id={id} colors={colors}/>
    <g className="app-key">
      <rect y="1.7" width="25" height="25" rx="6.4" fill={colors[3]}/>
      <rect width="25" height="25" rx="6.4" fill={`url(#${id})`}/>
      <path d="M1.5 7Q1.5 1.2 7 1.2H18Q23.5 1.2 23.5 7" fill="none" stroke="#fff" strokeOpacity=".48" strokeWidth="1.4"/>
      {children}
    </g>
  </g>;
}

export function AppGrid() {
  return <svg className="summit-object dock-app-grid" viewBox="0 0 64 64" fill="#fff" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round">
    <AppKey x={5} y={3.5} colors={['#72caff','#3183ff','#1652e0','#102b93']}>
      <circle cx="12.5" cy="13" r="8.4"/>
      <path className="dial-hand" d="M12.5 7.4V13L16.4 15" stroke="#143e9c" strokeWidth="2.6" fill="none"/>
      <circle cx="12.5" cy="13" r="1.6" fill="#ff8339"/>
    </AppKey>
    <AppKey x={34} y={3.5} colors={['#64eed5','#0ac2a4','#009d87','#006564']}>
      <path d="M5.6 13.2 10.2 17.8 19.6 8" fill="none" stroke="white" strokeOpacity=".48" strokeWidth="3.9"/>
      <path className="app-tick" d="M5.6 13.2 10.2 17.8 19.6 8" fill="none" stroke="white" strokeWidth="3.9" pathLength="1"/>
    </AppKey>
    <AppKey x={5} y={33.5} colors={['#ffda79','#ff9c25','#ff741f','#be3a09']}>
      <g className="app-chart" stroke="#fff" strokeWidth="3.6">
        <path d="M6.6 18V14"/><path d="M12.5 18V10"/><path d="M18.4 18V6"/>
      </g>
    </AppKey>
    <AppKey x={34} y={33.5} colors={['#ccabff','#9b61fb','#7836dd','#481897']}>
      <g className="paper-flight">
        <path d="M3 12 21 5 16 21 10 15Z"/>
        <path d="M9 14 19.6 6.4 11.4 16 9 19Z" fill="#cbb6ff"/>
      </g>
    </AppKey>
  </svg>;
}

export function DesktopScreen() {
  const id=useId();
  const paint=(name:string)=>`url(#${id}-${name})`;
  return <svg className="dock-display" viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <defs>
      <Glaze id={id+'-sky'} colors={['#113b9e','#2873ed','#6fc9ff','#ffddac']}/>
      <Glaze id={id+'-frame'} colors={['#53698d','#1b345e','#102a52','#081a3b']}/>
      <Glaze id={id+'-foot'} colors={['#62789b','#b9ccea','#eff7ff','#8ca4c4']}/>
      <Glaze id={id+'-sun'} colors={['#fff8b0','#ffb33e','#ff7021']}/>
      <clipPath id={id+'-panel'}><rect x="4.5" y="9" width="55" height="34" rx="2.6"/></clipPath>
    </defs>
    <path d="M26 46H38L40 56L45 57V59H19V57L24 56Z" fill={paint('foot')} stroke="#45618f" strokeWidth="1.2" strokeLinejoin="round"/>
    <path d="M20 57H44" stroke="white" strokeWidth="1.7" strokeLinecap="round"/>
    <rect x="1" y="5.5" width="62" height="44" rx="6.4" fill={paint('frame')}/>
    <path d="M3 11Q3 7 8 7H56Q61 7 61 11" stroke="#a6bfe9" strokeWidth="1.2"/>
    <g clipPath={paint('panel')}>
      <rect x="4" y="8" width="56" height="36" fill={paint('sky')}/>
      <circle className="display-sun" cx="46" cy="21" r="6.2" fill={paint('sun')}/>
      <path d="M2 40 15 27 30 37 43 30 48 33 61 24V45H2Z" fill="#b9e5ff"/>
      <g className="display-ridge">
        <path d="M0 44 16 33 26 18 40 34 50 38 61 44Z" fill="#f5fbff"/>
        <path className="ridge-light" d="M15 34 26 18 40 34" stroke="#ffe9a9" strokeWidth="2.2" pathLength="1" strokeLinejoin="round"/>
        <path d="M26 18 41 34 54 41 48 45H29L22 34 27 37 24 28 28 31Z" fill="#659fea"/>
        <path d="M0 43 17 32 14 38 22 33 19 39 30 44 41 35 47 38 65 30V49H0Z" fill="#174fb7"/>
        <path d="M5 47 21 42 28 39 37 43 52 36 63 40V48Z" fill="#103882"/>
      </g>
      <g className="display-window display-left">
        <rect x="7" y="12" width="19" height="15" rx="3" fill="#f8fbff" stroke="#123980" strokeWidth="1.2"/>
        <path d="M8 17H25M13 17V26" stroke="#6da4eb" strokeWidth="2"/>
      </g>
      <g className="display-window display-right">
        <rect x="36" y="27" width="21" height="14" rx="3" fill="#eef6ff" stroke="#183677" strokeWidth="1.2"/>
        <path d="M37 32H56" stroke="#76aaff" strokeWidth="2"/>
      </g>
    </g>
    <path d="M27 46H37" stroke="#a6c8ef" strokeWidth="1.7" strokeLinecap="round"/>
  </svg>;
}
