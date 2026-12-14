import {
  createElement,
  forwardRef,
  useId,
  useLayoutEffect,
  useRef,
  type ComponentType,
  type CSSProperties,
  type ReactElement,
  type Ref,
} from 'react';
import { useWindowContext } from '../window-context';
import { connect, type Surface } from './drivers.js';
import './controls.css';
import './porcelain.css';

interface Entry {
  id: number;
  name: string;
  state: string;
  date: string;
  checks?: readonly boolean[];
  archived?: boolean;
}
export interface RefractionProps<V> {
  appearance: 'refraction';
  value?: V;
  defaultValue?: V;
  onValueChange?: (value: V) => void;
  onAction?: (value?: string) => void;
  disabled?: boolean;
  label?: string;
  ref?: Ref<HTMLDivElement>;
  className?: string;
}
export type ProjectRows = {
  /** Current row for single-record editors. Omit to follow the first row. */
  activeId?: number;
  records: readonly [Entry, ...Entry[]];
  time?: string;
  minutes?: number;
  priority?: string;
  access?: string;
};
export type Labels<N extends number> = { labels?: readonly string[] & { length: N } };
type Attachment = ReturnType<typeof connect>;

// Overload only the explicit optical variant. Standard props, generics and
// native ref targets still go straight to the original implementation.
export function withRefraction<C extends ComponentType<any>, V, Options = unknown>(
  Standard: C,
  surface: Surface,
) {
  type Props = RefractionProps<V> & Options;
  const Control = forwardRef<HTMLDivElement, Props>((props, ref) => {
    const { active, enabled, root } = useWindowContext();
    const instance = useId().replace(/[^a-zA-Z0-9_-]/g, '');
    const stage = useRef<HTMLDivElement>(null);
    const attachment = useRef<Attachment | null>(null);
    const current = useRef(props);
    const { value, defaultValue, onValueChange, onAction, disabled, className, ...settings } = props;
    // For a linked data set keep gestures, focus, sort order and the active editor alive during field edits.
    const rows = 'records' in settings ? (settings.records as ProjectRows['records']) : undefined;
    const identity = JSON.stringify(
      rows
        ? {
            ...settings,
            activeId: undefined,
            time: undefined,
            minutes: undefined,
            priority: undefined,
            access: undefined,
            records: rows.map((row) => row.id),
          }
        : settings,
    );
    useLayoutEffect(() => {
      current.current = props;
    });
    useLayoutEffect(() => {
      const el = stage.current!;
      const live = connect(el, surface, { ...current.current, host: root?.current }, () => current.current);
      attachment.current = live;
      return () => {
        live.dispose();
        attachment.current = null;
      };
    }, [identity, root]);
    useLayoutEffect(() => {
      attachment.current?.activate(active && enabled && !disabled);
      attachment.current?.sync();
    });
    const style = { '--rf-w': surface.width + 'px', '--rf-h': surface.height + 'px' } as CSSProperties;
    return (
      <div
        ref={ref}
        style={style}
        className={['ksf-optical-control', className].filter(Boolean).join(' ')}
        role="group"
        aria-label={props.label}
        aria-disabled={disabled || undefined}
      >
        <div
          ref={stage}
          data-view="all"
          data-instance={'rf-' + instance}
          className="ksf-refraction"
          inert={disabled || !enabled}
        />
      </div>
    );
  });
  const Wrapped = forwardRef<unknown, Props>((props, ref) =>
    props.appearance === 'refraction'
      ? createElement(Control, { ...props, ref: ref as Ref<HTMLDivElement> })
      : createElement(Standard as ComponentType<any>, { ...props, ref }),
  );
  Wrapped.displayName = Standard.displayName || Standard.name;
  return Wrapped as unknown as ((props: Props) => ReactElement) & C;
}
