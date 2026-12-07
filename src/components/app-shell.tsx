"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useVault } from "@/components/vault-provider";
import { avatarErrorMessage, initialsFromEmail, uploadProfilePhoto } from "@/lib/avatar";
import { UiIcon, type IconName } from "@/components/ui-icon";
import { FolderTree } from "@/components/folder-tree";
import { folderEntries } from "@/lib/folders";

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/vault", label: "Bóveda", icon: "vault" },
  { href: "/shared", label: "Elementos compartidos", icon: "shared" },
  { href: "/trash", label: "Papelera", icon: "trash" },
];

const TOOLS: { href: string; label: string; icon: IconName }[] = [
  { href: "/tools/generator", label: "Generador de contraseñas", icon: "generator" },
  { href: "/tools/import", label: "Importar elementos", icon: "import" },
  { href: "/tools/masks", label: "Enmascarar email", icon: "mail" },
  { href: "/tools/health", label: "Salud de contraseñas", icon: "shield" },
  { href: "/tools/breaches", label: "Filtraciones", icon: "alert" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    locked,
    email,
    avatarUrl,
    subscription,
    search,
    setSearch,
    lock,
    logout,
    folders,
    items,
    createFolder,
    renameFolder,
    deleteFolder,
  } = useVault();
  const pathname = usePathname();
  const params = useSearchParams();
  const activeFolderId = params.get("folder");
  const router = useRouter();
  const searchRef = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [toolsExpanded, setToolsExpanded] = useState(() => pathname.startsWith("/tools/"));
  const [navPathname, setNavPathname] = useState(pathname);
  const [folderName, setFolderName] = useState("");
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [folderParentId, setFolderParentId] = useState("");
  const [folderDeleteError, setFolderDeleteError] = useState<string | null>(null);
  const [folderError, setFolderError] = useState<string | null>(null);
  const [folderBusy, setFolderBusy] = useState(false);
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const folderSavingRef = useRef(false);
  const orderedFolders = folderEntries(folders);
  const folderCounts = new Map<string, number>();
  for (const item of items) {
    if (item.folderId) folderCounts.set(item.folderId, (folderCounts.get(item.folderId) ?? 0) + 1);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l") {
        e.preventDefault();
        lock();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lock]);

  if (navPathname !== pathname) {
    setNavPathname(pathname);
    setNavOpen(false);
    if (pathname.startsWith("/tools/")) setToolsExpanded(true);
  }

  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNavOpen(false);
    };
    const mq = window.matchMedia("(min-width: 768px)");
    const onMq = () => {
      if (mq.matches) setNavOpen(false);
    };
    window.addEventListener("keydown", onKey);
    mq.addEventListener("change", onMq);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onMq);
      document.body.style.overflow = previousOverflow;
    };
  }, [navOpen]);

  useEffect(() => {
    if (!folderModalOpen) return;
    const t = window.setTimeout(() => {
      folderInputRef.current?.focus();
      folderInputRef.current?.select();
    }, 0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeFolderModal();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [folderModalOpen]);

  if (locked) return <>{children}</>;

  function closeFolderModal() {
    if (folderSavingRef.current) return;
    setFolderModalOpen(false);
    setEditingFolderId(null);
    setFolderName("");
    setFolderParentId("");
    setFolderError(null);
  }

  function openFolderModal(parentId = "") {
    setNavOpen(false);
    setEditingFolderId(null);
    setFolderParentId(parentId);
    setFolderName("");
    setFolderError(null);
    setFolderModalOpen(true);
  }

  function openRenameFolderModal(id: string) {
    const folder = folders.find((entry) => entry.id === id);
    if (!folder) return;
    setNavOpen(false);
    setEditingFolderId(id);
    setFolderParentId(folder.parentId || "");
    setFolderName(folder.name);
    setFolderError(null);
    setFolderModalOpen(true);
  }

  async function removeFolder(id: string, name: string) {
    if (!confirm(`¿Eliminar «${name}»? Sus registros quedarán sin carpeta. Sus subcarpetas pasarán al nivel principal y conservarán sus registros.`)) return;
    setFolderDeleteError(null);
    try {
      await deleteFolder(id);
      if (activeFolderId === id) router.replace("/vault");
    } catch (err) {
      setFolderDeleteError(err instanceof Error ? err.message : "No se pudo eliminar la carpeta");
    }
  }

  async function saveFolder(e?: React.FormEvent) {
    e?.preventDefault();
    if (folderSavingRef.current) return;
    const name = folderName.trim();
    if (!name) {
      setFolderError("Escribe un nombre para la carpeta");
      folderInputRef.current?.focus();
      return;
    }
    folderSavingRef.current = true;
    setFolderBusy(true);
    setFolderError(null);
    try {
      if (editingFolderId) await renameFolder(editingFolderId, name);
      else await createFolder(name, folderParentId || null);
      folderSavingRef.current = false;
      closeFolderModal();
    } catch (err) {
      setFolderError(err instanceof Error ? err.message : "No se pudo guardar la carpeta");
    } finally {
      folderSavingRef.current = false;
      setFolderBusy(false);
    }
  }

  const closeNav = () => setNavOpen(false);

  const sidebar = (mobile: boolean) => (
    <>
      <div className="mb-6 flex items-center justify-between gap-2 px-2">
        <Link href="/vault" onClick={closeNav} className="flex items-center gap-2">
          <div className="brand-mark">
            <UiIcon name="shield" size={24} />
          </div>
          <span className="text-lg font-bold tracking-tight">Cifra<span className="text-[var(--accent)]">Lock</span></span>
        </Link>
        {mobile ? (
          <button
            type="button"
            aria-label="Cerrar menú"
            onClick={closeNav}
            className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]"
          >
            ×
          </button>
        ) : null}
      </div>
      <nav aria-label="Navegación principal" className="space-y-1 text-sm">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={closeNav}
            aria-current={pathname === item.href ? "page" : undefined}
            className={`nav-link ${
              pathname === item.href
                ? "bg-[var(--accent)]/10 font-medium text-[var(--accent)]"
                : "text-[var(--muted)] hover:bg-[var(--surface-2)]"
            }`}
          >
            <UiIcon name={item.icon} size={19} />
            <span className="flex-1">{item.label}</span>
            {item.href === "/vault" ? <span className="nav-count">{items.length}</span> : null}
          </Link>
        ))}
      </nav>
      <div className="mt-6 flex min-h-40 flex-1 flex-col">
        <div className="flex items-center justify-between px-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
            Carpetas
          </div>
          <button
            type="button"
            title="Añadir carpeta"
            aria-label="Añadir carpeta"
            onClick={() => openFolderModal()}
            className="folder-add"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path
                d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"
                stroke="currentColor"
                strokeWidth="1.8"
              />
              <path d="M12 11v6M9 14h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="folder-list mt-2 min-h-0 flex-1 overflow-y-auto p-1">
          {folders.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-[var(--muted)]">Aún no hay carpetas.</p>
          ) : null}
          <FolderTree entries={orderedFolders} counts={folderCounts} activeId={pathname === "/vault" ? activeFolderId : null} onSelect={closeNav} onCreate={openFolderModal} onRename={openRenameFolderModal} onDelete={(id, name) => void removeFolder(id, name)} />
        </div>
        {folderDeleteError ? <p role="alert" className="mt-2 px-2 text-xs text-[var(--danger)]">{folderDeleteError}</p> : null}
      </div>
      <nav aria-label="Herramientas" className="mt-5 shrink-0 border-t border-[var(--border)] pt-3 text-sm">
        <button
          type="button"
          aria-expanded={toolsExpanded}
          aria-controls={`sidebar-tools-${mobile ? "mobile" : "desktop"}`}
          onClick={() => setToolsExpanded((expanded) => !expanded)}
          className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--accent)]"
        >
          Herramientas
          <UiIcon name={toolsExpanded ? "down" : "chevron"} size={16} />
        </button>
        <div id={`sidebar-tools-${mobile ? "mobile" : "desktop"}`} hidden={!toolsExpanded} className="mt-1 space-y-1">
        {TOOLS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={closeNav}
            aria-current={pathname === item.href ? "page" : undefined}
            className={`nav-link tool-link ${
              pathname === item.href
                ? "bg-[var(--accent)]/10 text-[var(--accent)]"
                : "text-[var(--muted)] hover:bg-[var(--surface-2)]"
            }`}
          >
            <UiIcon name={item.icon} size={18} />
            {item.label}
          </Link>
        ))}
        </div>
      </nav>
      <div className="sidebar-footer"><UiIcon name="lock" size={14} /> Cifrado de extremo a extremo</div>
    </>
  );

  return (
    <div className="app-shell flex h-dvh min-h-0 flex-1 overflow-hidden">
      <aside className="hidden h-full min-h-0 w-64 shrink-0 flex-col overflow-y-auto border-r border-[var(--border)] bg-[var(--surface)] px-4 py-5 md:flex">
        {sidebar(false)}
      </aside>

      {navOpen ? (
        <button
          type="button"
          aria-label="Cerrar menú"
          className="fixed inset-0 z-40 bg-black/40 md:hidden"
          onClick={closeNav}
        />
      ) : null}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto border-r border-[var(--border)] bg-[var(--surface)] px-3 py-4 shadow-xl transition-transform duration-200 md:hidden ${
          navOpen ? "translate-x-0" : "pointer-events-none -translate-x-full"
        }`}
        aria-hidden={!navOpen}
        inert={!navOpen}
      >
        {sidebar(true)}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="app-header flex shrink-0 items-center gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-3 py-3 md:gap-5 md:px-7">
          <button
            type="button"
            aria-label="Abrir menú"
            aria-expanded={navOpen}
            onClick={() => setNavOpen(true)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--foreground)] hover:bg-[var(--surface-2)] md:hidden"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
          <div className="relative min-w-0 flex-1 md:max-w-xl">
          <UiIcon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
          <input
            ref={searchRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Buscar en la bóveda"
            placeholder="Buscar en tu bóveda…"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[var(--accent)] md:pr-20"
          />
          <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-[var(--border)] bg-white px-1.5 py-0.5 text-[10px] text-[var(--muted)] md:block">Ctrl + F</kbd>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-3">
          <button type="button" className="ui-button ui-button-secondary header-lock" title="Bloquear bóveda (Ctrl + L)" aria-label="Bloquear bóveda" onClick={() => { lock(); router.push("/unlock"); }}>
            <UiIcon name="lock" size={16} /><span className="hidden lg:inline">Bloquear</span>
          </button>
          <div className="relative justify-self-end">
            <button
              type="button"
              aria-label="Menú de perfil"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
              className="rounded-full ring-2 ring-transparent hover:ring-[var(--border)]"
            >
              <Avatar email={email} url={avatarUrl} size={36} />
            </button>
            {menuOpen ? (
              <div className="absolute right-0 z-20 mt-2 w-72 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2 text-sm shadow-lg">
                <div className="flex flex-col items-center px-3 py-4">
                  <ProfilePhotoPicker />
                  <div className="mt-3 truncate text-center font-medium">{email}</div>
                  <div className="text-xs text-[var(--muted)]">{subscription.label}</div>
                </div>
                <Link
                  href="/plan"
                  className="block rounded-lg px-3 py-2 hover:bg-[var(--surface-2)]"
                  onClick={() => setMenuOpen(false)}
                >
                  Plan y suscripción
                </Link>
                <Link
                  href="/settings"
                  className="block rounded-lg px-3 py-2 hover:bg-[var(--surface-2)]"
                  onClick={() => setMenuOpen(false)}
                >
                  Ajustes y recuperación
                </Link>
                <button
                  type="button"
                  className="block w-full rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-2)]"
                  onClick={() => {
                    setMenuOpen(false);
                    lock();
                    router.push("/unlock");
                  }}
                >
                  Bloquear app  Ctrl + L
                </button>
                <button
                  type="button"
                  className="block w-full rounded-lg px-3 py-2 text-left text-[var(--danger)] hover:bg-[var(--surface-2)]"
                  onClick={() => void logout()}
                >
                  Cerrar sesión
                </button>
              </div>
            ) : null}
          </div>
          </div>
        </header>
        <main className="flex-1 overflow-auto">{children}</main>
      </div>

      {folderModalOpen ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
          onClick={closeFolderModal}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="folder-dialog-title"
            onSubmit={(e) => void saveFolder(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[var(--surface)] p-6 shadow-xl"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <h2 id="folder-dialog-title" className="text-lg font-semibold">{editingFolderId ? "Renombrar carpeta" : folderParentId ? "Añadir subcarpeta" : "Añadir carpeta"}</h2>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={closeFolderModal}
                disabled={folderBusy}
                className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--foreground)]"
              >
                ×
              </button>
            </div>
            <label className="relative block">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[var(--accent)]">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path
                    d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  />
                </svg>
              </span>
              <input
                aria-label="Nombre de la carpeta"
                ref={folderInputRef}
                value={folderName}
                disabled={folderBusy}
                onChange={(e) => {
                  setFolderName(e.target.value);
                  if (folderError) setFolderError(null);
                }}
                placeholder="Nombre de la carpeta"
                autoComplete="off"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)] py-2.5 pr-3 pl-10 text-sm outline-none focus:border-[var(--accent)]"
              />
            </label>
            {editingFolderId ? (
              <p className="mt-3 text-sm text-[var(--muted)]">Sus registros y subcarpetas conservarán su ubicación.</p>
            ) : <label className="mt-4 block text-sm">
              Carpeta superior
              <select value={folderParentId} onChange={(e) => setFolderParentId(e.target.value)} disabled={folderBusy} className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5 text-sm">
                <option value="">Nivel principal</option>
                {orderedFolders.map(({ folder, path }) => <option key={folder.id} value={folder.id}>{path}</option>)}
              </select>
            </label>}
            {folderError ? (
              <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{folderError}</p>
            ) : null}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={closeFolderModal} disabled={folderBusy} className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm hover:bg-[var(--surface-2)] disabled:opacity-50">Cancelar</button>
              <button
                type="submit"
                disabled={folderBusy || !folderName.trim()}
                className="rounded-lg bg-[var(--accent)] px-5 py-2 text-sm font-medium text-white hover:opacity-90 disabled:bg-[#c5cdd4] disabled:text-white"
              >
                {folderBusy ? "Guardando…" : editingFolderId ? "Guardar cambios" : "Guardar"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

function Avatar({
  email,
  url,
  size,
}: {
  email: string;
  url: string | null;
  size: number;
}) {
  const initials = initialsFromEmail(email);
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=""
        width={size}
        height={size}
        className="rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="flex items-center justify-center rounded-full bg-[var(--accent)] font-bold text-white"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {initials}
    </span>
  );
}

function ProfilePhotoPicker() {
  const { email, avatarUrl, setAvatarUrl } = useVault();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const url = await uploadProfilePhoto(file);
      setAvatarUrl(url);
    } catch (err) {
      setError(avatarErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative">
      <Avatar email={email} url={avatarUrl} size={88} />
      <button
        type="button"
        title="Cambiar foto"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        className="absolute -bottom-0.5 -right-0.5 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-white text-[var(--foreground)] shadow disabled:opacity-60"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path
            d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <circle cx="12" cy="14" r="3.2" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => void onFile(e.target.files?.[0])}
      />
      {error ? (
        <p className="absolute left-1/2 top-full z-10 mt-2 w-56 -translate-x-1/2 text-center text-[11px] text-[var(--danger)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

