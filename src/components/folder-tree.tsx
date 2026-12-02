"use client";

import Link from "next/link";
import { useState } from "react";
import { UiIcon } from "@/components/ui-icon";
import type { FolderEntry } from "@/lib/folders";

export function FolderTree({ entries, counts, activeId, onSelect, onCreate, onDelete }: {
  entries: FolderEntry[];
  counts: Map<string, number>;
  activeId: string | null;
  onSelect: () => void;
  onCreate: (parentId: string) => void;
  onDelete: (id: string, name: string) => void;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  return (
    <ul aria-label="Carpetas de la bóveda" className="space-y-0.5">
      {entries.filter((entry) => !entry.ancestors.some((id) => collapsed.has(id))).map(({ folder, depth, path, hasChildren }) => (
        <li key={folder.id} className="folder-tree-row" style={{ paddingLeft: Math.min(depth, 4) * 12 }}>
          {hasChildren ? (
            <button type="button" className="folder-tree-toggle" aria-label={`${collapsed.has(folder.id) ? "Expandir" : "Contraer"} ${path}`} aria-expanded={!collapsed.has(folder.id)} onClick={() => setCollapsed((prev) => {
              const next = new Set(prev);
              if (next.has(folder.id)) next.delete(folder.id); else next.add(folder.id);
              return next;
            })}>
              <UiIcon name={collapsed.has(folder.id) ? "chevron" : "down"} size={13} />
            </button>
          ) : <span className="w-5 shrink-0" />}
          <Link href={`/vault?folder=${encodeURIComponent(folder.id)}`} title={path} onClick={onSelect} aria-current={activeId === folder.id ? "page" : undefined} className="folder-tree-link">
            <UiIcon name="folder" size={16} className="shrink-0 text-[var(--accent)]/70" />
            <span className="min-w-0 flex-1 truncate">{folder.name}</span>
            <span className="folder-count">{counts.get(folder.id) ?? 0}</span>
          </Link>
          <button type="button" title={`Crear subcarpeta en ${path}`} aria-label={`Crear subcarpeta en ${path}`} className="folder-tree-action" onClick={() => {
            setCollapsed((prev) => { const next = new Set(prev); next.delete(folder.id); return next; });
            onCreate(folder.id);
          }}><UiIcon name="plus" size={14} /></button>
          <button type="button" title={`Eliminar carpeta ${path}`} aria-label={`Eliminar carpeta ${path}`} className="folder-tree-action folder-tree-delete" onClick={() => onDelete(folder.id, path)}><UiIcon name="close" size={13} /></button>
        </li>
      ))}
    </ul>
  );
}
