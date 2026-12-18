"use client";

/**
 * The window, as on the Mac (Shell/MainShell.swift): black chrome with a top
 * bar (sidebar, back, forward; search in the middle; New task, Agent and the
 * side panel on the right), the dark sidebar, the warm white page and the
 * side panel. New task is a flat dark modal in the middle of the window.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import {
  IoAdd, IoCalendarClearOutline, IoCalendarNumber, IoCalendarNumberOutline, IoCalendarClear, IoCheckbox, IoCheckboxOutline,
  IoChevronBack, IoChevronDown, IoChevronForward, IoCreateOutline, IoEllipsisHorizontal, IoFolderOutline,
  IoReader, IoReaderOutline, IoReturnDownBack, IoSearch, IoSparkles, IoSunny, IoSunnyOutline, IoFileTrayOutline,
  IoPartlySunnyOutline, IoCalendarOutline, IoSettingsOutline, IoLogOutOutline, IoPencil, IoCopyOutline, IoArchiveOutline,
  IoTrashOutline, IoTextOutline,
} from "react-icons/io5";
import { TbLayoutSidebar, TbLayoutSidebarRight } from "react-icons/tb";
import { api } from "@/convex/_generated/api";
import { cn } from "@/lib/utils";
import { useLx, useLxActions, dayOf, PRIORITY_RING, type Project, type Task } from "@/lib/lx/data";
import { useNav } from "@/lib/lx/nav";
import * as D from "@/lib/lx/days";
import { TaskMarker, ringOf } from "@/components/lx/ui";
import { LxMenu, LxMenuItem, LxMenuSeparator } from "@/components/lx/menu";
import { ProjectModal, ConfirmModal } from "@/components/lx/modal";
import { ProjectGlyph } from "@/components/ui/project-glyph";
import { SideRail } from "@/components/lx/SideRail";
import { TaskPanel } from "@/components/lx/TaskPanel";
import { DRAG_TYPE } from "@/components/lx/TaskRow";
import { usePersisted } from "@/lib/lx/store";
import { MiniCalendar } from "@/components/lx/TaskPanel";
import { TaskOptionsBar, useCreateFromDraft, useDraftDefaults, type TaskDraft } from "@/components/lx/TaskOptions";
import { Popover } from "@base-ui/react/popover";

const PAGES = [
  { href: "/today", label: "Today", icon: IoSunnyOutline, filled: IoSunny },
  { href: "/upcoming", label: "Upcoming", icon: IoCalendarNumberOutline, filled: IoCalendarNumber },
  { href: "/calendar", label: "Calendar", icon: IoCalendarClearOutline, filled: IoCalendarClear },
  { href: "/notes", label: "Notes", icon: IoReaderOutline, filled: IoReader },
  { href: "/tasks", label: "Tasks", icon: IoCheckboxOutline, filled: IoCheckbox },
] as const;

export function LxShell({ children, agent }: { children: ReactNode; agent?: ReactNode }) {
  const nav = useNav();
  const lx = useLx();
  const pathname = usePathname();
  const onSettings = pathname.startsWith("/settings");
  // The side panel shows the open task, else the agent, else the rail (as on the Mac).
  const agentShowing = !onSettings && nav.agentOpen && nav.openTaskId == null;
  const panelVisible = !onSettings && (nav.openTaskId != null || nav.agentOpen || nav.railOpen);

  // Escape closes the open task (the composer and search handle their own).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === "Escape" && !nav.composerOpen && !(el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) nav.openTask(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nav]);

  return (
    <div className="lx relative flex h-svh flex-col overflow-hidden bg-lx-chrome">
      <TopBar panelVisible={panelVisible} />
      <div className="flex min-h-0 flex-1 pb-3 pr-3">
        {!nav.sidebarHidden && <Sidebar />}
        <div className={cn("flex min-w-0 flex-1 gap-3", nav.sidebarHidden && "pl-3")}>
          <main className="relative min-w-0 flex-1 overflow-hidden rounded-[18px] bg-lx-canvas">{children}</main>
          {panelVisible && (
            <aside className="relative w-[320px] shrink-0 overflow-hidden rounded-[18px] bg-lx-canvas">
              {nav.openTaskId && lx ? <TaskPanel taskId={nav.openTaskId} /> : agentShowing ? null : <SideRail />}
            </aside>
          )}
        </div>
      </div>
      {nav.composerOpen && <Composer />}
      {agent}
    </div>
  );
}

/* ─── top bar ─── */

function ChromeButton({ label, onClick, active, disabled, children }: {
  label: string; onClick: () => void; active?: boolean; disabled?: boolean; children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full outline-none transition-colors active:scale-95 [&_svg]:size-[15px]",
        active ? "bg-[#2A292C] text-white" : "bg-lx-chrome-button text-white/[0.78] hover:bg-lx-chrome-hover",
        disabled && "text-white/[0.28] hover:bg-lx-chrome-button",
      )}
    >
      {children}
    </button>
  );
}

function TopBar({ panelVisible }: { panelVisible: boolean }) {
  const nav = useNav();
  const router = useRouter();
  return (
    <div className="relative z-[60] flex h-[52px] shrink-0 items-center gap-2 px-3">
      <ChromeButton label={nav.sidebarHidden ? "Show sidebar" : "Hide sidebar"} onClick={nav.toggleSidebar}><TbLayoutSidebar /></ChromeButton>
      <ChromeButton label="Back" onClick={() => router.back()}><IoChevronBack /></ChromeButton>
      <ChromeButton label="Forward" onClick={() => router.forward()}><IoChevronForward /></ChromeButton>
      <div className="flex-1" />
      <ChromeButton label="New task" active={nav.composerOpen} onClick={() => nav.setComposerOpen(!nav.composerOpen)}><IoCreateOutline /></ChromeButton>
      <ChromeButton label="Agent" active={nav.agentOpen} onClick={nav.toggleAgent}><IoSparkles /></ChromeButton>
      <ChromeButton label="Side panel" active={panelVisible} onClick={nav.toggleSidePanel}><TbLayoutSidebarRight /></ChromeButton>
      <div className="absolute left-1/2 top-1/2 z-[60] w-[420px] -translate-x-1/2 -translate-y-1/2"><SearchField /></div>
    </div>
  );
}

/* ─── search ─── */

/** One result in the top bar's search. */
type Hit =
  | { kind: "task"; id: string; task: Task }
  | { kind: "note"; id: string; note: { _id: string; notebookId: string; title: string; snippet: string } }
  | { kind: "project"; id: string; project: Project }
  | { kind: "notebook"; id: string; book: { _id: string; name: string; icon?: string; color?: string; noteCount?: number } }
  | { kind: "page"; id: string; href: string; label: string; icon: ReactNode };

const SEARCH_PAGES = [
  ...PAGES.map((p) => ({ href: p.href, label: p.label, Icon: p.icon })),
  { href: "/settings", label: "Settings", Icon: IoSettingsOutline },
];

/**
 * "Search, or create anything...": tasks, notes (title and text), projects,
 * notebooks and pages as you type. Arrows move across every group; Enter
 * opens the highlighted one, or files a new task in the Inbox.
 */
function SearchField() {
  const lx = useLx();
  const nav = useNav();
  const router = useRouter();
  const { createTask } = useLxActions();
  const [, setNotebook] = usePersisted<string | null>("lx.notes.notebook", null);
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const q = query.trim();
  const showing = focused && q.length > 0;
  const noteMatches = useQuery(api.notes.search, showing ? { query: q, limit: 6 } : "skip");
  const titles = useQuery(api.notes.titles, focused ? {} : "skip");
  const notebooks = useQuery(api.notebooks.list, focused ? {} : "skip");

  const groups = useMemo(() => {
    if (!q) return [] as { title: string; hits: Hit[] }[];
    const lower = q.toLowerCase();
    const out: { title: string; hits: Hit[] }[] = [];
    const tasks = lx.search(q).slice(0, 6).map((task): Hit => ({ kind: "task", id: "task:" + task._id, task }));
    if (tasks.length) out.push({ title: "Tasks", hits: tasks });
    // The server's matches (title and text) first; known titles fill in at once while it answers.
    const seen = new Set<string>();
    const notes: Hit[] = [];
    for (const n of noteMatches ?? []) if (!seen.has(n._id)) { seen.add(n._id); notes.push({ kind: "note", id: "note:" + n._id, note: n }); }
    for (const n of titles ?? []) {
      if (n.title.toLowerCase().includes(lower) && !seen.has(n._id)) { seen.add(n._id); notes.push({ kind: "note", id: "note:" + n._id, note: { ...n, snippet: "" } }); }
    }
    if (notes.length) out.push({ title: "Notes", hits: notes.slice(0, 6) });
    const projects = lx.projects.filter((p) => p.name.toLowerCase().includes(lower)).slice(0, 4)
      .map((project): Hit => ({ kind: "project", id: "project:" + project._id, project }));
    if (projects.length) out.push({ title: "Projects", hits: projects });
    const books = (notebooks ?? []).filter((b) => b.name.toLowerCase().includes(lower)).slice(0, 3)
      .map((book): Hit => ({ kind: "notebook", id: "notebook:" + book._id, book }));
    if (books.length) out.push({ title: "Notebooks", hits: books });
    const pages = SEARCH_PAGES.filter((p) => p.label.toLowerCase().includes(lower))
      .map((p): Hit => ({ kind: "page", id: "page:" + p.href, href: p.href, label: p.label, icon: <p.Icon /> }));
    if (pages.length) out.push({ title: "Go to", hits: pages });
    return out;
  }, [q, lx, noteMatches, titles, notebooks]);
  const hits = groups.flatMap((g) => g.hits);
  const selected = Math.min(index, hits.length);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); input.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const end = () => { setQuery(""); input.current?.blur(); };
  const open = (hit: Hit) => {
    switch (hit.kind) {
      case "task": nav.openTask(hit.task._id); break;
      case "note": router.push(`/notes/${hit.note._id}`); break;
      case "project": router.push(`/project/${hit.project._id}`); break;
      case "notebook": setNotebook(hit.book._id); router.push("/notes"); break;
      case "page": router.push(hit.href); break;
    }
    end();
  };
  const create = async () => {
    if (!q) return;
    end();
    const id = await createTask({ title: q });
    if (id) nav.openTask(id as string);
  };

  let offset = 0;
  return (
    <div className="relative">
      <div className={cn("flex h-8 items-center gap-2 rounded-full bg-lx-chrome-field px-3.5", focused && "ring-1 ring-white/[0.12]")}>
        <IoSearch className="size-[13px] text-lx-chrome-muted" />
        <input
          ref={input}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
          onFocus={() => { setFocused(true); nav.setComposerOpen(false); }}
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setIndex(Math.min(hits.length, selected + 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setIndex(Math.max(0, selected - 1)); }
            if (e.key === "Enter") { e.preventDefault(); if (hits[selected]) open(hits[selected]); else void create(); }
            if (e.key === "Escape") end();
          }}
          placeholder="Search, or create anything..."
          className="min-w-0 flex-1 bg-transparent text-[13.5px] text-white outline-none placeholder:text-lx-chrome-muted"
        />
        {!focused && <kbd className="rounded-[5px] bg-white/[0.08] px-1.5 py-px font-sans text-[11px] font-semibold text-lx-chrome-muted">⌘K</kbd>}
      </div>
      {showing && (
        <div className="absolute left-1/2 top-[38px] z-[60] w-[520px] -translate-x-1/2 rounded-2xl bg-lx-launcher p-2" onMouseDown={(e) => e.preventDefault()}>
          {groups.map((g) => (
            <div key={g.title}>
              <LauncherLabel>{g.title}</LauncherLabel>
              {g.hits.map((hit) => {
                const i = offset++;
                return <ResultRow key={hit.id} hit={hit} selected={selected === i} notebooks={notebooks ?? []} onClick={() => open(hit)} />;
              })}
            </div>
          ))}
          <LauncherLabel>Create</LauncherLabel>
          <button type="button" onClick={() => void create()}
            className={cn("flex w-full items-center gap-3 rounded-[10px] px-2.5 py-2 text-left", selected === hits.length && "bg-white/[0.08]")}>
            <span className="flex size-[22px] items-center justify-center rounded-full bg-lx-accent text-white"><IoAdd className="size-3.5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold text-white">{q}</span>
              <span className="block text-[12px] text-lx-chrome-muted">New task in the Inbox</span>
            </span>
            {selected === hits.length && <IoReturnDownBack className="size-3.5 text-lx-chrome-muted" />}
          </button>
        </div>
      )}
    </div>
  );
}

function LauncherLabel({ children }: { children: ReactNode }) {
  return <div className="px-2.5 pb-1 pt-2 text-[12px] font-semibold text-lx-chrome-muted">{children}</div>;
}

function ResultRow({ hit, selected, notebooks, onClick }: {
  hit: Hit; selected: boolean; notebooks: { _id: string; name: string }[]; onClick: () => void;
}) {
  const lx = useLx();
  const muted = "text-[12.5px] text-lx-chrome-muted";
  let icon: ReactNode, title: string, sub: string | undefined, trailing: ReactNode = null;
  switch (hit.kind) {
    case "task": {
      const project = lx.project(hit.task.projectId);
      const day = dayOf(hit.task);
      icon = <TaskMarker state={hit.task.status === "done" ? "done" : "open"} color={ringOf(hit.task)} size={18} />;
      title = hit.task.title;
      trailing = <>
        {project && <span className={cn("flex items-center gap-1.5", muted)}><span className="size-1.5 rounded-full" style={{ background: project.color }} />{project.name}</span>}
        {day && <span className={muted}>{D.short(day)}</span>}
      </>;
      break;
    }
    case "note": {
      const book = notebooks.find((b) => b._id === hit.note.notebookId);
      icon = <IoTextOutline className="size-[15px] text-lx-chrome-muted" />;
      title = hit.note.title || "Untitled";
      sub = hit.note.snippet || undefined;
      trailing = book && <span className={cn("truncate", muted)}>{book.name}</span>;
      break;
    }
    case "project": {
      const count = lx.openCount.get(hit.project._id) ?? 0;
      icon = <ProjectGlyph icon={hit.project.icon} className="size-[15px]" style={{ color: hit.project.color }} />;
      title = hit.project.name;
      trailing = <span className={muted}>{count === 1 ? "1 open" : `${count} open`}</span>;
      break;
    }
    case "notebook": {
      const count = hit.book.noteCount ?? 0;
      icon = <ProjectGlyph icon={hit.book.icon ?? "IoBook"} className="size-[15px]" style={{ color: hit.book.color ?? "#8b5cf6" }} />;
      title = hit.book.name;
      trailing = <span className={muted}>{count === 1 ? "1 note" : `${count} notes`}</span>;
      break;
    }
    case "page":
      icon = <span className="text-lx-chrome-muted [&_svg]:size-[15px]">{hit.icon}</span>;
      title = hit.label;
      trailing = <span className={muted}>Page</span>;
      break;
  }
  return (
    <button type="button" onClick={onClick} className={cn("flex w-full items-center gap-3 rounded-[10px] px-2.5 py-[7px] text-left", selected && "bg-white/[0.08]")}>
      <span className="flex w-[22px] justify-center">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-medium text-white">{title}</span>
        {sub && <span className="block truncate text-[12px] text-lx-chrome-muted">{sub}</span>}
      </span>
      {trailing}
    </button>
  );
}

/* ─── sidebar ─── */

function Sidebar() {
  const lx = useLx();
  const pathname = usePathname();
  const router = useRouter();
  const { signOut } = useClerk();
  const [folded, setFolded] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState<Project | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const removeProject = useMutation(api.projects.remove);
  const t = D.today();
  const todayCount = (lx.byDay.get(t) ?? []).filter((x) => x.source !== "google_calendar" && !x.parentTaskId).length + lx.overdue.length;

  return (
    <nav className="flex w-[236px] shrink-0 flex-col">
      <div className="lx-noscroll min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-1.5">
        <div className="space-y-0.5">
          {PAGES.map((p) => {
            const selected = pathname.startsWith(p.href);
            const Icon = selected ? p.filled : p.icon;
            return (
              <button key={p.href} type="button" onClick={() => router.push(p.href)}
                className={cn("flex h-8 w-full items-center gap-2.5 rounded-full px-3 text-left outline-none transition-colors",
                  selected ? "bg-lx-chrome-selection" : "hover:bg-white/[0.04]")}>
                <Icon className={cn("size-[15px] shrink-0", selected ? "text-lx-accent" : "text-lx-chrome-icon")} />
                <span className={cn("flex-1 truncate text-[14px] font-medium", selected ? "text-white" : "text-white/[0.88]")}>{p.label}</span>
                {p.href === "/today" && todayCount > 0 && <span className="text-[12px] font-medium text-lx-chrome-heading">{todayCount}</span>}
              </button>
            );
          })}
        </div>

        <div className="flex items-center pb-1 pl-3 pr-1 pt-5">
          <button type="button" onClick={() => setFolded((f) => !f)} className="flex items-center gap-1 text-[12px] font-semibold text-lx-chrome-heading outline-none">
            Projects <IoChevronDown className={cn("size-2.5 transition-transform", folded && "-rotate-90")} />
          </button>
          <div className="flex-1" />
          <button type="button" aria-label="New project" title="New project" onClick={() => setCreating(true)}
            className="flex size-[22px] items-center justify-center rounded-md text-lx-chrome-heading outline-none hover:bg-white/[0.06]">
            <IoAdd className="size-3.5" />
          </button>
        </div>

        {!folded && (
          <div className="space-y-0.5">
            {lx.projects.map((p) => (
              <ProjectRow key={p._id} project={p} count={lx.openCount.get(p._id) ?? 0} selected={pathname === `/project/${p._id}`}
                onEdit={() => setEditing(p)} onDelete={() => setDeleting(p)} />
            ))}
            {lx.loaded && lx.projects.length === 0 && <div className="px-3 py-2 text-[13px] text-lx-chrome-heading">No projects yet</div>}
            {lx.archived.length > 0 && (
              <>
                <button type="button" onClick={() => setShowArchived((v) => !v)}
                  className="mt-1.5 flex h-8 w-full items-center gap-2.5 px-3 text-[13px] text-lx-chrome-heading outline-none">
                  {showArchived ? <IoChevronDown className="size-2.5" /> : <IoChevronForward className="size-2.5" />} Archived
                </button>
                {showArchived && lx.archived.map((p) => (
                  <ProjectRow key={p._id} project={p} count={0} selected={pathname === `/project/${p._id}`}
                    onEdit={() => setEditing(p)} onDelete={() => setDeleting(p)} />
                ))}
              </>
            )}
          </div>
        )}
      </div>
      <div className="pb-1 pl-4">
        <LxMenu side="top" align="start" trigger={
          <button type="button" aria-label="More" title="More" className="flex size-[30px] items-center justify-center text-lx-chrome-muted outline-none hover:text-white">
            <IoEllipsisHorizontal className="size-4" />
          </button>}>
          <LxMenuItem icon={<IoSettingsOutline />} onClick={() => router.push("/settings")}>Settings…</LxMenuItem>
          <LxMenuSeparator />
          <LxMenuItem icon={<IoLogOutOutline />} onClick={() => void signOut({ redirectUrl: "/" })}>Sign out</LxMenuItem>
        </LxMenu>
      </div>
      <ProjectModal open={creating} onClose={() => setCreating(false)} />
      <ProjectModal open={!!editing} onClose={() => setEditing(null)} project={editing} />
      <ConfirmModal open={!!deleting} onClose={() => setDeleting(null)} title={`Delete ${deleting?.name ?? "project"}?`}
        message="Its tasks are kept and moved to the Inbox with no project. This cannot be undone." action="Delete project"
        onConfirm={async () => {
          if (!deleting) return;
          if (pathname === `/project/${deleting._id}`) router.push("/today");
          await removeProject({ id: deleting._id });
        }} />
    </nav>
  );
}

export function ProjectMenuItems({ project, onRename, onEdit, onDelete, showOpen = true }: {
  project: Project; onRename?: () => void; onEdit: () => void; onDelete: () => void; showOpen?: boolean;
}) {
  const router = useRouter();
  const update = useMutation(api.projects.update);
  const duplicate = useMutation(api.projects.duplicate);
  const archived = project.status === "archived";
  return (
    <>
      {showOpen && <LxMenuItem icon={<IoFolderOutline />} onClick={() => router.push(`/project/${project._id}`)}>Open</LxMenuItem>}
      {onRename && <LxMenuItem icon={<IoTextOutline />} onClick={onRename}>Rename</LxMenuItem>}
      <LxMenuItem icon={<IoPencil />} onClick={onEdit}>Edit project</LxMenuItem>
      <LxMenuItem icon={<IoCopyOutline />} onClick={() => void duplicate({ id: project._id })}>Duplicate</LxMenuItem>
      <LxMenuItem icon={<IoArchiveOutline />} onClick={() => void update({ id: project._id, status: archived ? "active" : "archived" } as never)}>{archived ? "Restore" : "Archive"}</LxMenuItem>
      <LxMenuSeparator />
      <LxMenuItem icon={<IoTrashOutline />} destructive onClick={onDelete}>Delete</LxMenuItem>
    </>
  );
}

function ProjectRow({ project, count, selected, onEdit, onDelete }: {
  project: Project; count: number; selected: boolean; onEdit: () => void; onDelete: () => void;
}) {
  const router = useRouter();
  const { update } = useLxActions();
  const updateProject = useMutation(api.projects.update);
  const lx = useLx();
  const [hovered, setHovered] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(project.name);
  const [targeted, setTargeted] = useState(false);
  const archived = project.status === "archived";
  const commit = () => {
    setRenaming(false);
    const name = draft.trim();
    if (name && name !== project.name) void updateProject({ id: project._id, name } as never);
  };
  const showMenu = hovered || menuOpen;

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) { e.preventDefault(); setTargeted(true); } }}
      onDragLeave={() => setTargeted(false)}
      onDrop={(e) => {
        setTargeted(false);
        const id = e.dataTransfer.getData(DRAG_TYPE);
        const task = lx.task(id);
        if (task && task.projectId !== project._id) void update(task, { projectId: project._id });
      }}
      className={cn("flex h-8 items-center rounded-full transition-colors",
        selected ? "bg-lx-chrome-selection" : targeted ? "bg-white/[0.1]" : hovered ? "bg-white/[0.04]" : "")}
    >
      {renaming ? (
        <div className="flex flex-1 items-center gap-2.5 px-3">
          <ProjectGlyph icon={project.icon} className="size-[15px]" style={{ color: project.color }} />
          <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
            onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setRenaming(false); }}
            className="min-w-0 flex-1 bg-transparent text-[14px] font-medium text-white outline-none" />
        </div>
      ) : (
        <>
          <button type="button" onClick={() => router.push(`/project/${project._id}`)}
            onDoubleClick={() => { setDraft(project.name); setRenaming(true); }}
            className="flex h-full min-w-0 flex-1 items-center gap-2.5 pl-3 text-left outline-none">
            <ProjectGlyph icon={project.icon} className="size-[15px]" style={{ color: project.color }} />
            <span className={cn("flex-1 truncate text-[14px] font-medium", archived ? "text-lx-chrome-muted" : "text-white")}>{project.name}</span>
            {count > 0 && !showMenu && <span className="pr-3 text-[12px] font-medium text-lx-chrome-heading">{count}</span>}
          </button>
          <div className={cn(showMenu ? "block" : "hidden")}>
            <LxMenu onOpenChange={setMenuOpen} align="start" trigger={
              <button type="button" aria-label="Project actions" title="Project actions" className="flex h-[30px] w-[30px] items-center justify-center text-white/80 outline-none">
                <IoEllipsisHorizontal className="size-3.5" />
              </button>}>
              <ProjectMenuItems project={project} onRename={() => { setDraft(project.name); setRenaming(true); }} onEdit={onEdit} onDelete={onDelete} />
            </LxMenu>
          </div>
        </>
      )}
    </div>
  );
}

/* ─── New task modal ─── */

function Composer() {
  const nav = useNav();
  const pathname = usePathname();
  const createFromDraft = useCreateFromDraft();
  const fresh = useDraftDefaults();
  const t = D.today();
  const projectFromPage = pathname.startsWith("/project/") ? pathname.split("/")[2] : undefined;
  const [title, setTitle] = useState("");
  // Start where the user is: the planned day on Today, the open project.
  const [draft, setDraft] = useState<TaskDraft>(() => fresh({
    day: pathname.startsWith("/today") ? nav.planDay : projectFromPage ? undefined : t, projectId: projectFromPage,
  }));
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const days: { label: string; value?: string; icon: ReactNode }[] = [
    { label: "Inbox", value: undefined, icon: <IoFileTrayOutline /> },
    { label: "Today", value: t, icon: <IoSunnyOutline /> },
    { label: "Tomorrow", value: D.addDays(t, 1), icon: <IoPartlySunnyOutline /> },
    { label: "Next week", value: D.addDays(t, 7), icon: <IoCalendarOutline /> },
  ];
  const otherDay = draft.day && !days.some((d) => d.value === draft.day) ? draft.day : undefined;
  const close = () => nav.setComposerOpen(false);
  const add = async () => {
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      const id = await createFromDraft(title, draft);
      close();
      if (id) nav.openTask(id as string);
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !picking) close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/[0.28] animate-in fade-in duration-150" onClick={close} />
      <div className="relative -mt-[120px] w-[500px] rounded-2xl bg-lx-launcher p-4 animate-in fade-in zoom-in-[0.97] duration-150">
        <div className="flex items-center gap-2.5">
          <TaskMarker state="open" color={PRIORITY_RING[draft.priority]} size={20} />
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") void add(); }}
            placeholder="New task" className="min-w-0 flex-1 bg-transparent text-[17px] font-semibold text-white outline-none placeholder:text-lx-chrome-muted" />
        </div>
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {days.map((d) => (
            <LauncherChip key={d.label} selected={draft.day === d.value} icon={d.icon} onClick={() => setDraft({ ...draft, day: d.value })}>{d.label}</LauncherChip>
          ))}
          {/* Any other date: shows it once picked. */}
          <Popover.Root open={picking} onOpenChange={setPicking}>
            <Popover.Trigger render={<span><LauncherChip selected={!!otherDay} icon={<IoCalendarNumberOutline />}>{otherDay ? D.short(otherDay) : "Date"}</LauncherChip></span>} />
            <Popover.Portal>
              <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-[80]">
                <Popover.Popup className="lx w-[262px] rounded-xl border border-lx-border bg-white p-3 outline-none">
                  <MiniCalendar selection={draft.day ?? t} onPick={(d) => { setDraft({ ...draft, day: d }); setPicking(false); }} />
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </div>
        <div className="mt-3.5"><TaskOptionsBar draft={draft} onChange={setDraft} dark showsDate={false} /></div>
        <div className="mt-3.5 flex items-center justify-end gap-1.5">
          <button type="button" onClick={close} className="h-8 rounded-full bg-lx-launcher-chip px-4 text-[13.5px] font-semibold text-white/[0.88] outline-none hover:bg-[#333236]">Cancel</button>
          <button type="button" onClick={() => void add()} disabled={!title.trim() || saving}
            className="h-8 rounded-full bg-lx-accent px-4 text-[13.5px] font-semibold text-white outline-none hover:bg-lx-accent-press disabled:bg-lx-launcher-chip disabled:text-lx-chrome-muted">
            Add task
          </button>
        </div>
      </div>
    </div>
  );
}

function LauncherChip({ children, icon, selected, onClick }: { children: ReactNode; icon?: ReactNode; selected?: boolean; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className={cn("flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold outline-none transition-colors [&_svg]:size-[12px]",
        selected ? "bg-lx-accent text-white" : "bg-lx-launcher-chip text-white/[0.88] hover:bg-[#333236] [&_svg]:text-lx-chrome-muted")}>
      {icon}{children}
    </button>
  );
}
