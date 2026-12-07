"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { UiIcon } from "@/components/ui-icon";
import type { FolderEntry } from "@/lib/folders";

export function FolderTree({ entries, counts, activeId, onSelect, onCreate, onRename, onDelete }: {
  entries: FolderEntry[];
  counts: Map<string, number>;
  activeId: string | null;
  onSelect: () => void;
  onCreate: (parentId: string) => void;
  onRename: (id: string) => void;
  onDelete: (id: string, name: string) => void;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [menu, setMenu] = useState<{ id: string; left: number; top: number } | null>(null);
  const menuId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuEntry = menu ? entries.find((entry) => entry.folder.id === menu.id) : undefined;

  useEffect(() => {
    if (!menu) return;
    menuRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const outside = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node) && !triggerRef.current?.contains(event.target as Node)) setMenu(null);
    };
    const dismiss = (event: Event) => {
      if (!(event.target instanceof Node) || !menuRef.current?.contains(event.target)) setMenu(null);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [menu]);

  function closeMenu() {
    setMenu(null);
    triggerRef.current?.focus();
  }

  return (
    <>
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
          <button type="button" title={`Opciones de ${path}`} aria-label={`Opciones de ${path}`} aria-haspopup="menu" aria-expanded={menu?.id === folder.id} aria-controls={menu?.id === folder.id ? menuId : undefined} className="folder-tree-action" onClick={(event) => {
            if (menu?.id === folder.id) { closeMenu(); return; }
            const trigger = event.currentTarget;
            const rect = trigger.getBoundingClientRect();
            triggerRef.current = trigger;
            setMenu({ id: folder.id, left: Math.max(8, Math.min(rect.right - 208, window.innerWidth - 216)), top: Math.max(8, rect.bottom + 144 <= window.innerHeight ? rect.bottom + 4 : rect.top - 140) });
          }}><UiIcon name="more" size={18} /></button>
        </li>
      ))}
    </ul>
    {menu && menuEntry ? createPortal(
      <div id={menuId} ref={menuRef} role="menu" aria-label={`Acciones de ${menuEntry.path}`} className="folder-action-menu" style={{ left: menu.left, top: menu.top }} onKeyDown={(event) => {
        if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeMenu(); }
        if (event.key === "Tab") closeMenu();
        const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
          event.preventDefault();
          const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
          buttons[next]?.focus();
        }
      }}>
        <button type="button" role="menuitem" onClick={() => {
          closeMenu();
          setCollapsed((prev) => { const next = new Set(prev); next.delete(menuEntry.folder.id); return next; });
          onCreate(menuEntry.folder.id);
        }}><UiIcon name="plus" size={16} />Crear subcarpeta</button>
        <button type="button" role="menuitem" onClick={() => { closeMenu(); onRename(menuEntry.folder.id); }}><UiIcon name="edit" size={16} />Renombrar</button>
        <button type="button" role="menuitem" className="folder-menu-delete" onClick={() => { closeMenu(); onDelete(menuEntry.folder.id, menuEntry.path); }}><UiIcon name="trash" size={16} />Eliminar</button>
      </div>, document.body,
    ) : null}
    </>
  );
}
