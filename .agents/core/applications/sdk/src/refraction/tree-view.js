import { recordData } from './records.js';
import { disclosure } from './reveal.js';
export function mount(motionState) {
  const { $, clamp, config, cue, el, focusNode, optionsKeys, root, round, setAttr, travellingFace } =
    motionState;
  const revealPanel = disclosure(motionState);
  const { records, terms, pad, stateOf, statusColor } = recordData(config);
  let current = records[0].id;
  const record = () => records.find((r) => r.id === current);
  let expanded = true;
  function selectRecord(id) {
    current = id;
    renderTree();
  }
  const tree = $('#tree'),
    treeIndicator = travellingFace(tree, 'treeFace');
  // One playhead per disclosure. A change of mind reverses at the current cut.

  function renderTree() {
    const oldTop = tree.scrollTop;
    const root = tree.firstElementChild;
    const opening = !!root && root.getAttribute('aria-expanded') === 'false' && expanded;
    const closeBranch = () => {
      tree.querySelectorAll('.leaf').forEach((n) => n.remove());
      treeIndicator.hide();
      tree.querySelector('.treeFace')?.remove();
    };
    if (root) {
      setAttr(root, 'expanded', expanded);
      if (!expanded) {
        if ((tree.children.length > 1 && !tree._reveal) || (tree._opening && tree._reveal)) {
          for (const b of tree.querySelectorAll('.leaf')) b.inert = true;
          revealPanel(tree, false, tree.clientHeight - root.offsetHeight, 265, closeBranch);
        }
        return;
      }
      if (opening && tree._reveal) {
        for (const b of tree.querySelectorAll('.leaf')) b.inert = false;
        revealPanel(tree, true, 0, 265, closeBranch);
      }
    }
    const enter = opening && tree.childElementCount === 1;
    const entries = [record(), ...records.filter((r) => !r.archived && r !== record())].sort(
      (a, b) => a.id - b.id,
    );
    const key = JSON.stringify(entries.map((r) => [r.id, r.name]));
    if (root && expanded && !enter && tree.dataset.items === key) {
      for (const leaf of tree.querySelectorAll('button.leaf')) {
        const active = +leaf.dataset.ref === current;
        if ((leaf.getAttribute('aria-selected') === 'true') !== active) setAttr(leaf, 'selected', active);
      }
      const h = root.offsetHeight,
        y = h * entries.indexOf(record());
      if (h) tree.scrollTop = clamp(round(oldTop / h) * h, y + 2 * h - tree.clientHeight, y);
      treeIndicator.follow(tree.querySelector('[aria-selected=true]'));
      return;
    }
    tree.dataset.items = key;
    if (root) tree.replaceChildren(root);
    else tree.replaceChildren();
    const rootEl = root || el('button', '产品资料');
    rootEl.setAttribute('role', 'treeitem');
    setAttr(rootEl, 'level', 1);
    setAttr(rootEl, 'expanded', expanded);
    rootEl.onclick = (e) => {
      expanded = !expanded;
      renderTree();
      if (!e.detail) focusNode(tree.firstChild);
    };
    if (!root) tree.append(rootEl);
    if (!expanded) {
      treeIndicator.hide();
      return;
    }
    entries.forEach((r, j) => {
      const b = el('button');
      b.className = 'leaf';
      b.dataset.ref = r.id;
      b.setAttribute('role', 'treeitem');
      setAttr(b, 'level', 2);
      setAttr(b, 'selected', r === record());
      b.title = r.name;
      b.append(el('span', r.name));
      b.onclick = (e) => {
        treeIndicator.press();
        selectRecord(r.id);
        if (!e.detail) focusNode($('#tree [aria-selected=true]'));
      };
      tree.append(b);
      if (enter && j < 3)
        cue(
          b.firstChild,
          'leaf',
          [
            { opacity: 0.2, translate: '-5px 0' },
            { opacity: 1, translate: '0 0' },
          ],
          205,
          j * 21,
        );
    });
    const h = rootEl.offsetHeight,
      y = h * entries.indexOf(record());
    if (h) tree.scrollTop = clamp(round(oldTop / h) * h, y + 2 * h - tree.clientHeight, y);
    treeIndicator.follow(tree.querySelector('[aria-selected=true]'), enter);
    if (enter) revealPanel(tree, true, tree.clientHeight - h, 265, closeBranch);
  }
  tree.onkeydown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      if (e.target !== tree.firstChild) {
        if (e.key === 'ArrowLeft') focusNode(tree.firstChild);
        return;
      }
      expanded = e.key === 'ArrowRight';
      renderTree();
      if (expanded) tree.children[1].focus();
      else focusNode(tree.firstChild);
    } else if (expanded) optionsKeys(tree, e);
  };
  renderTree();
  return { read: () => current, write: selectRecord, refresh: renderTree };
}
