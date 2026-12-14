import '@ksf/sdk/component-examples/catalog-examples.css';
import { useState } from 'react';
import { Kbd } from '@ksf/sdk/kbd';
import { ToggleGroup } from '@ksf/sdk/toggle-group';
export function KbdBasicExample() {
  const [platform, set] = useState('macOS'),
    [down, press] = useState('');
  return (
    <div className="ksf-atlas">
      <div className="ka-bar">
        <ToggleGroup
          label="快捷键平台"
          size="small"
          value={platform}
          onValueChange={set}
          options={['macOS', 'Windows'].map((value) => ({ label: value, value }))}
        />
        <small>按住一行，高亮对应快捷键</small>
      </div>
      <div className="ka-key-list">
        {[
          ['查找文件', 'P'],
          ['打开命令面板', 'Shift', 'P'],
          ['退出预览', 'Esc'],
        ].map(([action, ...keys]) => (
          <button
            key={action}
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              press(action);
            }}
            onLostPointerCapture={() => press('')}
            onKeyDown={(e) => {
              if (['Enter', ' '].includes(e.key)) press(action);
            }}
            onKeyUp={() => press('')}
            onBlur={() => press('')}
          >
            {action}
            <span>
              {[...(keys[0] === 'Esc' ? [] : [platform === 'macOS' ? '⌘' : 'Ctrl']), ...keys].map((key) => (
                <Kbd key={key} pressed={action === down} aria-label={key === '⌘' ? 'Command' : key}>
                  {key}
                </Kbd>
              ))}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
