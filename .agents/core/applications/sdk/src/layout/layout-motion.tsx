import { Component, type ReactElement, type RefObject } from 'react';
import { WindowContext } from '../window-context';

interface Props {
  root: RefObject<HTMLDivElement | null>;
  layout: string;
  children: ReactElement;
}
type Snapshot = Map<Element, DOMRect> | null;

// Capture the actual old boxes before React updates the DOM. No observers, idle
// frames or measurements on mount, resizing, pointer moves or content updates.
export class LayoutMotion extends Component<Props, unknown, Snapshot> {
  static contextType = WindowContext;
  declare context: React.ContextType<typeof WindowContext>;
  private running = new Set<Animation>();

  getSnapshotBeforeUpdate(previous: Props): Snapshot {
    if (previous.layout === this.props.layout) return null;
    const el = this.props.root.current,
      view = el?.ownerDocument.defaultView;
    if (
      !el ||
      !view ||
      !this.context.active ||
      !this.context.enabled ||
      el.ownerDocument.hidden ||
      !el.animate ||
      !view.matchMedia ||
      view.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return null;
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height || box.bottom < 0 || box.top > view.innerHeight) return null;
    return new Map(Array.from(el.children, (child) => [child, child.getBoundingClientRect()]));
  }
  private stop() {
    this.running.forEach((animation) => animation.cancel());
    this.running.clear();
  }
  componentDidUpdate(previous: Props, _state: unknown, before: Snapshot) {
    if (previous.layout === this.props.layout && this.context.active && this.context.enabled) return;
    this.stop();
    const root = this.props.root.current;
    if (!before || !root) return;
    const bounds = root.getBoundingClientRect();
    const moves = Array.from(root.children, (child) => ({
      child,
      box: before.get(child),
      next: child.getBoundingClientRect(),
    }));
    for (const { child, box, next } of moves) {
      if (!next.width || !next.height) continue;
      // A row can turn into a full-width stack. Move towards the old centre only
      // as far as the new container permits, without stretching text or controls.
      const dx = box ? box.x + box.width / 2 - next.x - next.width / 2 : 0;
      const dy = box ? box.y + box.height / 2 - next.y - next.height / 2 : 6;
      const x = Math.max(bounds.left - next.left, Math.min(dx, bounds.right - next.right));
      const y = Math.max(bounds.top - next.top, Math.min(dy, bounds.bottom - next.bottom));
      const resized = !box || Math.abs(next.width - box.width) + Math.abs(next.height - box.height) > 1;
      if (!resized && Math.abs(x) + Math.abs(y) < 1) continue;
      const animation = child.animate(
        [
          { translate: x + 'px ' + y + 'px', scale: resized ? '.975' : '1' },
          { translate: '0 0', scale: '1' },
        ],
        { duration: 240, easing: 'cubic-bezier(.2,.84,.24,1)', composite: 'add' },
      );
      this.running.add(animation);
      animation.onfinish = animation.oncancel = () => {
        this.running.delete(animation);
      };
    }
  }
  componentWillUnmount() {
    this.stop();
  }
  render() {
    return this.props.children;
  }
}
