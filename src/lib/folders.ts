import type { FolderDecrypted } from "./types";

export type FolderEntry = {
  folder: FolderDecrypted;
  depth: number;
  path: string;
  ancestors: string[];
  hasChildren: boolean;
};

/** Parent-first order with full paths, including legacy roots and orphaned data. */
export function folderEntries(folders: FolderDecrypted[]): FolderEntry[] {
  const ids = new Set(folders.map((folder) => folder.id));
  const children = new Map<string | null, FolderDecrypted[]>();
  for (const folder of folders) {
    const parent = folder.parentId && ids.has(folder.parentId) ? folder.parentId : null;
    const siblings = children.get(parent) ?? [];
    siblings.push(folder);
    children.set(parent, siblings);
  }
  const result: FolderEntry[] = [];
  const visited = new Set<string>();
  const walk = (roots: FolderDecrypted[]) => {
    const stack = roots.toReversed().map((folder) => ({ folder, ancestors: [] as string[], names: [] as string[] }));
    while (stack.length) {
      const { folder, ancestors, names } = stack.pop()!;
      if (visited.has(folder.id)) continue;
      visited.add(folder.id);
      const nested = children.get(folder.id) ?? [];
      const path = [...names, folder.name];
      result.push({ folder, depth: ancestors.length, path: path.join(" / "), ancestors, hasChildren: nested.length > 0 });
      for (const child of nested.toReversed()) {
        stack.push({ folder: child, ancestors: [...ancestors, folder.id], names: path });
      }
    }
  };
  walk(children.get(null) ?? []);
  // A malformed cycle must not hang the UI or make folders disappear.
  walk(folders.filter((folder) => !visited.has(folder.id)));
  return result;
}
