import { CategorySymbol } from './library-art';
import { type CatalogGroup } from './catalog';
import type { LibraryController } from './library-controller';

// Put the most useful direct links next to their group. Names and availability
// always come from the catalog, including when a delivery changes.
const picks: Record<string, string[]> = {
  layout: ['LAY-01', 'LAY-02', 'LAY-03'],
  actions: ['ACT-01', 'ACT-05', 'ACT-07'],
  ai: ['INP-31', 'INP-37', 'DSP-23'],
  inputs: ['INP-01', 'INP-05', 'INP-07'],
  display: ['DSP-03', 'DSP-04', 'DSP-06'],
  media: ['DSP-09', 'DSP-15', 'DSP-16'],
  flows: ['NAV-05', 'NAV-09'],
  extensions: ['EXT-07', 'EXT-03', 'EXT-04'],
};
export function CategoryCard({
  group,
  controller: c,
}: {
  group: CatalogGroup;
  controller: LibraryController;
}) {
  const title = (
    <button
      className="category-entry"
      type="button"
      aria-label={'查看' + group.label}
      onClick={() => c.selectGroup(group.id)}
    >
      <span className="category-id">
        <CategorySymbol group={group.id} />
      </span>
      <strong>{group.label}</strong>
      <span className="category-total">{group.items.length}</span>
      <span className="category-go" aria-hidden="true">
        →
      </span>
    </button>
  );
  if (!c.filtering)
    return (
      <div className="category-row">
        {title}
        <div className="category-links">
          {(
            picks[group.id]?.flatMap((id) => group.items.filter((i) => i.id === id)) ??
            group.items.slice(0, 3)
          )
            .filter((item) => item?.available)
            .map((item) => (
              <button
                key={item.id}
                type="button"
                aria-label={'打开' + item.label + '详情'}
                onClick={() => c.selectItem(item)}
              >
                {item.label}
              </button>
            ))}
        </div>
      </div>
    );
  return (
    <section className="category-matches">
      {title}
      <div>
        {group.items.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-label={'查看 ' + item.name + ' 详情'}
            onClick={() => c.selectItem(item)}
          >
            <span className="match-title">
              {item.label}
              <small>{item.name}</small>
              {!item.available && <span className="match-planned">待实现</span>}
            </span>
            <span className="match-purpose">{item.purpose}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
