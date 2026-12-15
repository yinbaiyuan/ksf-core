// Static crops of the approved artwork. Vite embeds these in the local app bundle.
export const icons = {
  assistant: new URL('./art/assistant.png', import.meta.url).href,
  partner: new URL('./art/partner.png', import.meta.url).href,
  competency: new URL('./art/competency.png', import.meta.url).href,
  'data-package': new URL('./art/data-package.png', import.meta.url).href,
};

const night = {
  node: { assistant: '#90caff', partner: '#ceb6ff', competency: '#73ddce', 'data-package': '#ffc580' },
  incoming: '#c9a2ff',
  outgoing: '#46e4ce',
};
const day = {
  node: { assistant: '#235fb5', partner: '#7146be', competency: '#077a70', 'data-package': '#ac5811' },
  incoming: '#7942c5',
  outgoing: '#007f79',
};
// A partner has an internal glass highlight. Reserve its exterior for a
// stationary selection indicator, even when the graph is playing.
export function focusRing(type, paused, selected) {
  if (type === 'partner') return selected ? 'still' : 'none';
  return paused ? 'still' : 'orbit';
}

export function starColors(light) {
  return light ? day : night;
}

// Trace the outer silhouettes in native PNG coordinates. Using the same path
// for SVG and Canvas preserves internal shadows, including the bot's dark face.
export const silhouettes = {
  assistant: {
    size: 314,
    path: 'M8 157a148.5 147.5 0 1 0 297 0a148.5 147.5 0 1 0-297 0Z',
  },
  partner: {
    size: 382,
    path: [
      'M97 112Q94 101 102 90Q108 64 149 64Q168 47 191 58',
      'C220 76 242 68 256 100Q291 118 268 166L250 204',
      'Q239 231 249 253C266 286 345 292 360 353Q364 363 349 363',
      'L33 363Q16 363 22 349C37 292 106 290 140 264',
      'L136 253Q116 249 111 226L106 184L109 178Q94 179 92 161',
      'Q93 153 105 153L106 146L110 143Q114 118 122 110',
      'Q116 105 121 98Q107 93 97 112Z',
    ].join(' '),
  },
  competency: {
    size: 388,
    path: [
      'M230 21Q239 15 246 23L291 94Q297 103 293 115',
      'L244 301Q242 311 235 317L160 367Q151 373 144 365',
      'L95 294Q91 286 94 276L142 91Q145 80 152 75Z',
    ].join(' '),
  },
  'data-package': {
    size: 360,
    path: [
      'M163 23Q179 16 195 23L312 79Q327 86 327 103',
      'V248Q327 265 313 273L194 336Q180 344 165 336',
      'L46 273Q32 266 32 248V103Q32 86 46 80Z',
    ].join(' '),
  },
};
