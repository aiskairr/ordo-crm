const russianNameCollator = new Intl.Collator("ru", {
  sensitivity: "base",
  numeric: true,
});

export function compareRussianNames(left: string, right: string) {
  return russianNameCollator.compare(left.trim(), right.trim());
}

export function sortByRussianName<T extends { name: string }>(items: readonly T[]) {
  return [...items].sort((left, right) => compareRussianNames(left.name, right.name));
}
