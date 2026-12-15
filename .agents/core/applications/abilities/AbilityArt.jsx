import React from 'react';
import { createLucideIcon, Layers } from 'lucide-react';
import { IconLight } from './IconLight.jsx';
import { icons, silhouettes } from './starSymbols.js';

// Keep the filter at the same stroke weight as the source tree.
export const typeIcons = {
  assistant: createLucideIcon('orb', [
    ['circle', { cx: 12, cy: 12, r: 9.5, key: 'face' }],
    ['path', { d: 'M8.5 9v5m6-5v5', strokeWidth: 2.6, key: 'eyes' }],
  ]),
  partner: createLucideIcon('partner', [
    ['path', { d: 'M6 10V8a6 6 0 0 1 12 0v2a6 6 0 0 1-12 0ZM2.5 22c.5-3.5 4-5.8 9.5-5.8s9 2.3 9.5 5.8', key: 'bust' }],
    ['path', { d: 'M6 8h4v1a2 2 0 0 1-4 0m4-1h3m0 0h4v1a2 2 0 0 1-4 0Z', key: 'glasses' }],
  ]),
  competency: createLucideIcon('crystal', [
    ['path', { d: 'M4 16 8 5l8-3 4 6-4 11-8 3Z', key: 'crystal' }],
    ['path', { d: 'M8 5l5 4 7-1M4 16l6-1 6 4M13 9l-3 6', key: 'facets' }],
  ]),
  'data-package': Layers,
};

export function AbilityArt({ type, size = 28, className = '' }) {
  const clip = React.useId();
  const [hovered, setHovered] = React.useState(false);
  const { size: edge, path } = silhouettes[type];
  return (
    <svg
      className={`ab-ability-art ${className}`}
      data-kind={type}
      onPointerEnter={(e) => setHovered(e.pointerType !== 'touch' && !e.buttons)}
      onPointerLeave={() => setHovered(false)}
      onPointerCancel={() => setHovered(false)}
      aria-hidden="true"
      width={size}
      height={size}
      viewBox={`0 0 ${edge} ${edge}`}
    >
      <defs>
        <clipPath id={clip}>
          <path d={path} />
        </clipPath>
      </defs>
      <image href={icons[type]} width={edge} height={edge} clipPath={`url(#${clip})`} />
      {hovered && <IconLight type={type} />}
    </svg>
  );
}
