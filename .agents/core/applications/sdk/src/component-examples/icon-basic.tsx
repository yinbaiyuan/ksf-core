import '@ksf/sdk/component-examples/catalog-examples.css';
import { useState, type SVGProps } from 'react';
import { Icon } from '@ksf/sdk/icon';
import { Button } from '@ksf/sdk/button';
import { ToggleGroup } from '@ksf/sdk/toggle-group';
import { themeVars } from '@ksf/sdk/theme';
// Local SVG examples; Icon also accepts SVG components from a library chosen by the app.
type GlyphProps = SVGProps<SVGSVGElement>;
const Search = (props: GlyphProps) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} {...props}>
    <circle cx={10} cy={10} r={6} />
    <path d="M15 15l6 6" />
  </svg>
);
const Folder = (props: GlyphProps) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} {...props}>
    <path d="M3 7V4h7l3 3h8v13H3z" />
  </svg>
);
const CircleCheck = (props: GlyphProps) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} {...props}>
    <circle cx={12} cy={12} r={9} />
    <path d="M7 12l3 3 7-7" />
  </svg>
);
const TriangleAlert = (props: GlyphProps) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} {...props}>
    <path d="M12 3l10 18H2zM12 8v6m0 3v1" />
  </svg>
);

const glyphs = [
  { name: '文件夹', icon: Folder, color: themeVars.primary },
  { name: '搜索', icon: Search, color: themeVars.foreground },
  { name: '完成', icon: CircleCheck, color: themeVars.success },
  { name: '注意', icon: TriangleAlert, color: themeVars.warning },
];
export function IconBasicExample() {
  const [size, setSize] = useState('24'),
    [item, select] = useState(glyphs[0]),
    [angle, turn] = useState(0);
  return (
    <div className="ksf-atlas">
      <div className="ka-bar">
        <ToggleGroup
          size="small"
          label="图标尺寸"
          options={['16', '24', '32', '48'].map((value) => ({ value, label: value }))}
          value={size}
          onValueChange={setSize}
        />
        <Button size="small" onClick={() => turn((n) => n + 90)}>
          旋转 90°
        </Button>
      </div>
      <div className="ka-glyph">
        <div className="ka-stage">
          <Icon
            icon={item.icon}
            size={Number(size)}
            label={item.name}
            rotate={angle}
            style={{ color: item.color }}
          />
        </div>
        <div className="ka-picks">
          {glyphs.map((g) => (
            <button key={g.name} type="button" aria-pressed={g === item} onClick={() => select(g)}>
              <Icon icon={g.icon} size={18} style={{ color: g.color }} />
              {g.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
