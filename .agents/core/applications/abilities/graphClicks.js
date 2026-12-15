// Both renderers report node activations on pointer-up. In a focused graph,
// wait briefly before opening details: resizing the canvas after the first
// click would otherwise move the node away from the second click.
export function graphClicks({ choose, refocus }, timers = globalThis) {
  let pending = null;
  function cancel() {
    if (pending) timers.clearTimeout(pending.timer);
    pending = null;
  }
  function click(key, focused) {
    const repeat = pending && pending.key === key;
    cancel();
    if (!focused || !key) return choose(key);
    if (repeat) return refocus(key);
    pending = {
      key,
      timer: timers.setTimeout(() => {
        pending = null;
        choose(key);
      }, 290),
    };
  }
  // Paint the hit before the double-click window closes. The focus ring
  // belongs to the centre, even while a neighbour's details are open.
  function feedbackKey(pressed, detail, center) {
    if (!center) return null;
    // A closed inspector (including compact windows) defaults to the centre.
    return pressed ?? pending?.key ?? detail ?? center;
  }
  return { click, cancel, feedbackKey };
}
