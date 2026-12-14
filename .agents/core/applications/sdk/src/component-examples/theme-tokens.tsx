import '@ksf/sdk/component-examples/catalog-examples.css';
import { useState } from 'react';
import { Button } from '@ksf/sdk/button';
import {
  themeColors,
  themeColorNames,
  themeColorProperties,
  themeColorDefinitions,
  type ThemeColorName,
} from '@ksf/sdk/theme';
const groups = Array.from(new Set(themeColorNames.map((name) => themeColorDefinitions[name].group)));
export function ThemeTokensExample() {
  const [role, select] = useState<ThemeColorName>('primary'),
    [copied, report] = useState('');
  const token = themeColorProperties[role],
    spec = themeColorDefinitions[role];
  async function copy() {
    try {
      await navigator.clipboard.writeText(token);
      report(token);
    } catch {
      report('error');
    }
  }
  return (
    <div className="ksf-atlas ka-palette">
      <div
        className="ka-tones"
        role="toolbar"
        aria-label="语义色板，左右方向键切换"
        onKeyDown={(event) => {
          if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
          const keys = Array.from(event.currentTarget.querySelectorAll('button'));
          const index = keys.indexOf(event.target as HTMLButtonElement);
          if (index < 0) return;
          event.preventDefault();
          const next =
            event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? keys.length - 1
                : (index + keys.length + (event.key === 'ArrowRight' ? 1 : -1)) % keys.length;
          keys[next].focus();
          keys[next].click();
        }}
      >
        {groups.map((group) => (
          <div key={group}>
            <small>{group}</small>
            <div>
              {themeColorNames
                .filter((name) => themeColorDefinitions[name].group === group)
                .map((name) => (
                  <button
                    key={name}
                    type="button"
                    aria-label={themeColorDefinitions[name].label}
                    title={themeColorDefinitions[name].label}
                    aria-pressed={name === role}
                    tabIndex={name === role ? 0 : -1}
                    onClick={() => {
                      select(name);
                      report('');
                    }}
                    style={{ backgroundColor: themeColors.light[name] }}
                  >
                    <i style={{ backgroundColor: themeColors.dark[name] }} />
                  </button>
                ))}
            </div>
          </div>
        ))}
      </div>
      <div className="ka-readout">
        <div aria-live="polite">
          <strong>{spec.label}</strong>
          <div>{spec.usage}</div>
          <div className="ka-row">
            <code>{token}</code>
            <Button size="small" onClick={copy}>
              {copied === token ? '已复制' : '复制变量'}
            </Button>
          </div>
          {copied === 'error' && <small>请选中变量名手动复制</small>}
        </div>
        <div className="ka-proofs">
          {(['light', 'dark'] as const).map((mode) => (
            <div
              key={mode}
              data-ksf-theme={mode}
              style={{ background: themeColors[mode].background, color: themeColors[mode].foreground }}
            >
              <div style={{ backgroundColor: themeColors[mode][role] }} />
              <span>
                {mode === 'light' ? '浅色' : '深色'} <code>{themeColors[mode][role].toUpperCase()}</code>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
