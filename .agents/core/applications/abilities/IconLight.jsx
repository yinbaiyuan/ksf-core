import React from 'react';
import { silhouettes } from './starSymbols.js';
import './iconLight.css';

// Only the active icon mounts this transparent layer. Its coordinates match
// the source artwork, so the graph and the inline icons share one animation.
export function IconLight({ type }) {
  const id = React.useId();
  const { size, path } = silhouettes[type];
  return (
    <svg className="ab-icon-light" viewBox={`0 0 ${size} ${size}`} width="100%" height="100%" aria-hidden="true">
      {type === 'assistant' && (
        <>
          <g className="ab-eyelids" fill="#071325">
            <rect x="71" y="80" width="38" height="97" rx="19" />
            <rect x="142" y="80" width="38" height="97" rx="19" />
            <g className="ab-blink" fill="#e4fbff">
              <rect x="76" y="85" width="28" height="86" rx="14" />
              <rect x="147" y="85" width="28" height="86" rx="14" />
            </g>
          </g>
          <path className="ab-orb-light" d="M84 278Q210 249 299 139" pathLength="100" stroke="#9cfaff" strokeWidth="10" strokeLinecap="round" fill="none" />
        </>
      )}
      {type === 'partner' && (
        <>
          {/* Decorative reflection on the icon glass, independent of the static artwork. */}
          <defs>
            <clipPath id={id}>
              <circle cx="191" cy="191" r="171" />
            </clipPath>
            <linearGradient id={id + '-glass'}>
              <stop stopColor="#9265f7" stopOpacity="0" />
              <stop offset=".34" stopColor="#bb93ff" stopOpacity=".4" />
              <stop offset=".64" stopColor="#efe7ff" stopOpacity=".87" />
              <stop offset=".72" stopColor="white" stopOpacity=".96" />
              <stop offset="1" stopColor="#a7caff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g clipPath={`url(#${id})`}>
            <g transform="rotate(24 191 191)">
              <rect className="ab-glass-sweep" width="138" height="382" fill={`url(#${id}-glass)`} />
              <rect className="ab-glass-echo" width="44" height="382" fill={`url(#${id}-glass)`} />
            </g>
          </g>
        </>
      )}
      {type === 'competency' && (
        <>
          <defs>
            <clipPath id={id}><path d={path} /></clipPath>
            <linearGradient id={id + '-band'} x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#c2fff6" stopOpacity="0" />
              <stop offset=".52" stopColor="#edfffb" stopOpacity=".95" />
              <stop offset="1" stopColor="#70ffdc" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g clipPath={`url(#${id})`}>
            <path className="ab-facet-left" d="M94 285L149 81L181 88L127 288Z" fill="#6cffe8" />
            <path className="ab-facet-right" d="M206 302L263 99L295 105L239 312Z" fill="#b8fff2" />
            <path className="ab-refraction" d="M70 42L322 -43V68L70 153Z" fill={`url(#${id}-band)`} />
          </g>
          <path className="ab-tip" d="M239 3L249 27L277 36L249 45L239 74L230 45L201 36L230 27Z" fill="white" stroke="#a3ffef" strokeWidth="4" />
        </>
      )}
      {type === 'data-package' && (
        <g fill="#ffda62" stroke="#fff9ca" strokeWidth="9" strokeLinejoin="round">
          {[62, 0, -62].map((offset) => (
            <g key={offset} transform={`translate(0 ${offset})`}>
              <path className="ab-layer" d="M70 180L126 154L180 180L234 154L290 180L180 235Z" />
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}
