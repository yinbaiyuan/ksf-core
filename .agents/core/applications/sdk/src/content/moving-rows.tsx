import { Component, createRef, type ReactNode } from 'react';

type Rows = { ids: readonly string[]; enabled: boolean; children: ReactNode };
type Positions = Map<Element, number>;

// Capture visual positions before React reorders the actual rows. A second
// sort samples the in-flight positions. No clones, timers, or delayed data.
export class MovingRows extends Component<Rows, {}, Positions | null> {
  private body = createRef<HTMLTableSectionElement>();
  private flights = new Set<Animation>();

  getSnapshotBeforeUpdate(prev: Rows) {
    const body = this.body.current;
    if (
      !body ||
      !this.props.enabled ||
      !prev.enabled ||
      (prev.ids.length === this.props.ids.length && prev.ids.every((id, i) => id === this.props.ids[i]))
    )
      return null;
    if (
      body.ownerDocument.hidden ||
      body.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return null;
    const top = body.getBoundingClientRect().top;
    return new Map(Array.from(body.rows, (row) => [row, row.getBoundingClientRect().top - top] as const));
  }

  private stop() {
    for (const animation of this.flights) animation.cancel();
    this.flights.clear();
  }
  componentDidUpdate(_prev: Rows, _state: {}, old?: Positions | null) {
    if (!old || !this.body.current) {
      if (!this.props.enabled) this.stop();
      return;
    }
    this.stop();
    const body = this.body.current,
      top = body.getBoundingClientRect().top;
    const moves = Array.from(body.rows, (row) => ({
      row,
      dy: old.has(row) ? old.get(row)! + top - row.getBoundingClientRect().top : 7,
    }));
    for (const { row, dy } of moves) {
      if (!(Math.abs(dy) > 0.5) || !row.animate) continue;
      const animation = row.animate(
        [
          { translate: '0 ' + dy + 'px', opacity: 0.56 },
          {
            translate: '0 ' + -Math.sign(dy) * Math.min(1.8, Math.abs(dy) * 0.025) + 'px',
            opacity: 1,
            offset: 0.81,
          },
          { translate: '0 0', opacity: 1 },
        ],
        { duration: 264 + Math.min(116, Math.abs(dy) * 0.9), easing: 'cubic-bezier(.22,.72,.28,1)' },
      );
      this.flights.add(animation);
      animation.onfinish = animation.oncancel = () => {
        this.flights.delete(animation);
      };
    }
  }
  componentWillUnmount() {
    this.stop();
  }
  render() {
    return <tbody ref={this.body}>{this.props.children}</tbody>;
  }
}
