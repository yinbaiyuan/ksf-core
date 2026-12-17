import type { AIModelOption } from './ai-model-types';
import { aiEffortLabels as names, type AIReasoningEffort } from './ai-tasks.ts';
import { Select } from './select';
export interface AIEffortSelectProps {
  model: AIModelOption;
  inherited?: AIReasoningEffort;
  value?: AIReasoningEffort;
  disabled?: boolean;
  onChange: (value?: AIReasoningEffort) => void;
}
export function AIEffortSelect({ model, inherited, value, onChange, disabled }: AIEffortSelectProps) {
  const supported = (Object.keys(names) as AIReasoningEffort[]).filter((k) => model.efforts?.includes(k));
  const base = inherited ?? model.defaultEffort;
  const current = value ?? base;
  const invalid = current !== undefined && !supported.some((k) => k === current);
  return (
    <Select
      label="推理强度"
      disabled={disabled || model.disabled || (!supported.length && value === undefined)}
      value={value ?? 'inherit'}
      error={invalid ? '此模型不支持当前强度，请调整配置' : undefined}
      options={[
        {
          value: 'inherit',
          disabled: base !== undefined && !supported.some((k) => k === base),
          label: !supported.length
            ? '不可指定强度'
            : base
              ? '继承 · ' + (names[base as AIReasoningEffort] ?? base)
              : '继承模型默认值',
        },
        ...(invalid && value
          ? [{ value, label: '本轮 · ' + names[value] + '（不支持）', disabled: true }]
          : []),
        ...supported.map((k) => ({
          value: k,
          label: '本轮 · ' + names[k],
          description: model.effortHints?.[k],
        })),
      ]}
      onValueChange={(v) => onChange(supported.find((k) => k === v))}
    />
  );
}
