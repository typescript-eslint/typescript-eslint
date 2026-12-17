interface PathEntry<Item> {
  item: Item;
  lowestIndex: number;
  remaining: Iterator<Item>;
}

/**
 * Groups items that can be reached from each other, using Tarjan's strongly
 * connected components algorithm. Two items have the same value in the returned
 * map if following `getNext` from either one leads to the other.
 *
 * This isn't recursive because files can contain very long chains of items.
 */
export function groupByCycle<Item>(
  items: Iterable<Item>,
  getNext: (item: Item) => Iterable<Item>,
): Map<Item, Item> {
  const groups = new Map<Item, Item>();
  const indices = new Map<Item, number>();
  const ungrouped: Item[] = [];
  const path: PathEntry<Item>[] = [];

  function visit(item: Item): void {
    path.push({
      item,
      lowestIndex: indices.size,
      remaining: getNext(item)[Symbol.iterator](),
    });
    indices.set(item, indices.size);
    ungrouped.push(item);
  }

  for (const root of items) {
    if (!indices.has(root)) {
      visit(root);
    }

    for (let entry = path.at(-1); entry; entry = path.at(-1)) {
      const next = entry.remaining.next();
      if (!next.done) {
        const index = indices.get(next.value);
        if (index == null) {
          visit(next.value);
        } else if (!groups.has(next.value)) {
          entry.lowestIndex = Math.min(entry.lowestIndex, index);
        }
        continue;
      }

      path.pop();
      const previous = path.at(-1);
      if (previous) {
        previous.lowestIndex = Math.min(
          previous.lowestIndex,
          entry.lowestIndex,
        );
      }

      if (entry.lowestIndex === indices.get(entry.item)) {
        const start = ungrouped.lastIndexOf(entry.item);
        for (const member of ungrouped.splice(start)) {
          groups.set(member, entry.item);
        }
      }
    }
  }

  return groups;
}
