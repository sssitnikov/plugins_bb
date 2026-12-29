type Section = { id: string; name: string };
export type Folder = Section & {
  path: string;
  ancestors: string[];
  parent: string;
};
export function folderTree(
  sections: readonly Section[],
  prefs: Record<string, string>,
) {
  const byId = new Map(sections.map((s) => [s.id, s]));
  const children = new Map<string, Section[]>();
  for (const s of sections) {
    const parent = prefs["parent:" + s.id];
    const key = byId.has(parent) ? parent : "";
    const group = children.get(key) ?? [];
    group.push(s);
    children.set(key, group);
  }
  const ordered: Folder[] = [];
  const visited = new Set<string>();
  function visit(s: Section, ancestors: string[], prefix: string) {
    if (visited.has(s.id)) return;
    visited.add(s.id);
    const path = prefix + s.name;
    ordered.push({ ...s, path, ancestors, parent: ancestors.at(-1) || "" });
    for (const child of children.get(s.id) ?? [])
      visit(child, [...ancestors, s.id], path + " / ");
  }
  for (const s of children.get("") ?? []) visit(s, [], "");
  // Recover orphaned cycles without hiding any of the user's sections.
  for (const s of sections) visit(s, [], "");
  return ordered;
}
export function canPlace(
  folders: readonly Folder[],
  source: string,
  target: string,
) {
  if (!folders.some((f) => f.id === source)) return false;
  if (!target) return true;
  const dest = folders.find((f) => f.id === target);
  return !!dest && source !== target && !dest.ancestors.includes(source);
}
