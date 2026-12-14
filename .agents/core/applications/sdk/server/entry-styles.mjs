// CSS is delivered by the host before mount. Include the styles of lazy
// chunks too, since a library entry itself does not insert stylesheet links.
export function stylesForEntry(graph, entry, emitted) {
  const root = Object.values(graph).find(chunk => 'frontend/' + chunk.file === entry);
  if (!root) throw Error('Missing frontend entry in build manifest: ' + entry);
  const visited = new Set(), styles = new Set();
  function visit(chunk) {
    if (visited.has(chunk)) return;
    visited.add(chunk);
    for (const key of [...(chunk.imports ?? []), ...(chunk.dynamicImports ?? [])]) {
      if (!graph[key]) throw Error('Missing frontend dependency: ' + key);
      visit(graph[key]);
    }
    for (const path of chunk.css ?? []) {
      const file = 'frontend/' + path;
      if (!emitted.includes(file)) throw Error('Missing frontend stylesheet: ' + file);
      styles.add(file);
    }
  }
  visit(root);
  return [...styles];
}
