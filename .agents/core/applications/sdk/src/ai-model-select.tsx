import type { AIModelOption } from './ai-model-types';
import { Select } from './select';
export interface AIModelSelectProps {
  models: readonly AIModelOption[];
  inherited: string;
  value?: string;
  disabled?: boolean;
  onChange: (id?: string) => void;
}
export function AIModelSelect({ models, inherited, value, disabled, onChange }: AIModelSelectProps) {
  const base = models.find((m) => m.id === inherited);
  const current = value ?? inherited;
  const unavailable = !models.some((m) => m.id === current && !m.disabled);
  return (
    <Select
      label="模型"
      disabled={disabled}
      error={unavailable ? '当前模型不可用，请重新选择' : undefined}
      value={value === undefined ? 'inherit' : 'pick:' + value}
      options={[
        { label: '继承 · ' + (base?.label ?? inherited), value: 'inherit', disabled: !base || base.disabled },
        ...(value !== undefined && !models.some((m) => m.id === value)
          ? [{ value: 'pick:' + value, label: '本轮 · ' + value + '（不可用）', disabled: true }]
          : []),
        ...models.map((m) => ({
          label: '本轮 · ' + m.label,
          value: 'pick:' + m.id,
          disabled: m.disabled,
          description: m.description,
          icon: m.icon,
        })),
      ]}
      onValueChange={(v) => onChange(v === 'inherit' ? undefined : v.slice(5))}
    />
  );
}
