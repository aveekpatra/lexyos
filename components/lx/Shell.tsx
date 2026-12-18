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
import { useMutation } from "convex/react";
import {
  IoAdd, IoCalendarClearOutline, IoCalendarNumber, IoCalendarNumberOutline, IoCalendarClear, IoCheckbox, IoCheckboxOutline,
  IoChevronBack, IoChevronDown, IoChevronForward, IoCreateOutline, IoEllipsisHorizontal, IoFolderOutline, IoFlag,
  IoReader, IoReaderOutline, IoReturnDownBack, IoSearch, IoSparkles, IoSunny, IoSunnyOutline, IoFileTrayOutline,
  IoPartlySunnyOutline, IoCalendarOutline, IoSettingsOutline, IoLogOutOutline, IoPencil, IoCopyOutline, IoArchiveOutline,
  IoTrashOutline, IoTextOutline,
} from "react-icons/io5";
import { TbLayoutSidebar, TbLayoutSidebarRight } from "react-icons/tb";
import { api } from "@/convex/_generated/api";
import { cn } from "@/lib/utils";
import { useLx, useLxActions, dayOf, PRIORITY_LABEL, PRIORITY_RING, type Priority, type Project, type Task } from "@/lib/lx/data";
import { useNav } from "@/lib/lx/nav";
import * as D from "@/lib/lx/days";
import { TaskMarker, ringOf } from "@/components/lx/ui";
import { LxMenu, LxMenuItem, LxMenuSeparator } from "@/components/lx/menu";
import { ProjectModal, ConfirmModal } from "@/components/lx/modal";
import { ProjectGlyph } from "@/components/ui/project-glyph";
import { SideRail } from "@/components/lx/SideRail";
import { TaskPanel } from "@/components/lx/TaskPanel";
import { DRAG_TYPE } from "@/components/lx/TaskRow";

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

function SearchField() {
  const lx = useLx();
  const nav = useNav();
  const { createTask } = useLxActions();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [index, setIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const matches = useMemo(() => lx.search(query).slice(0, 8), [lx, query]);
  const showing = focused && query.trim().length > 0;
  const selected = Math.min(index, matches.length);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); input.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const end = () => { setQuery(""); input.current?.blur(); };
  const openMatch = (t: Task) => { nav.openTask(t._id); end(); };
  const create = async () => {
    const title = query.trim();
    if (!title) return;
    end();
    const id = await createTask({ title });
    if (id) nav.openTask(id as string);
  };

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
            if (e.key === "ArrowDown") { e.preventDefault(); setIndex(Math.min(matches.length, selected + 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setIndex(Math.max(0, selected - 1)); }
            if (e.key === "Enter") { e.preventDefault(); if (matches[selected]) openMatch(matches[selected]); else void create(); }
            if (e.key === "Escape") end();
          }}
          placeholder="Search, or create anything..."
          className="min-w-0 flex-1 bg-transparent text-[13.5px] text-white outline-none placeholder:text-lx-chrome-muted"
        />
        {!focused && <kbd className="rounded-[5px] bg-white/[0.08] px-1.5 py-px font-sans text-[11px] font-semibold text-lx-chrome-muted">⌘K</kbd>}
      </div>
      {showing && (
        <div className="absolute left-1/2 top-[38px] z-[60] w-[520px] -translate-x-1/2 rounded-2xl bg-lx-launcher p-2" onMouseDown={(e) => e.preventDefault()}>
          {matches.length > 0 && <LauncherLabel>Tasks</LauncherLabel>}
          {matches.map((t, i) => <ResultRow key={t._id} task={t} selected={selected === i} onClick={() => openMatch(t)} />)}
          <LauncherLabel>Create</LauncherLabel>
          <button type="button" onClick={() => void create()}
            className={cn("flex w-full items-center gap-3 rounded-[10px] px-2.5 py-2 text-left", selected === matches.length && "bg-white/[0.08]")}>
            <span className="flex size-[22px] items-center justify-center rounded-full bg-lx-accent text-white"><IoAdd className="size-3.5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold text-white">{query.trim()}</span>
              <span className="block text-[12px] text-lx-chrome-muted">New task in the Inbox</span>
            </span>
            {selected === matches.length && <IoReturnDownBack className="size-3.5 text-lx-chrome-muted" />}
          </button>
        </div>
      )}
    </div>
  );
}

function LauncherLabel({ children }: { children: ReactNode }) {
  return <div className="px-2.5 pb-1 pt-2 text-[12px] font-semibold text-lx-chrome-muted">{children}</div>;
}

function ResultRow({ task, selected, onClick }: { task: Task; selected: boolean; onClick: () => void }) {
  const lx = useLx();
  const project = lx.project(task.projectId);
  const day = dayOf(task);
  return (
    <button type="button" onClick={onClick} className={cn("flex w-full items-center gap-3 rounded-[10px] px-2.5 py-[7px] text-left", selected && "bg-white/[0.08]")}>
      <span className="flex w-[22px] justify-center"><TaskMarker state={task.status === "done" ? "done" : "open"} color={ringOf(task)} size={18} /></span>
      <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-white">{task.title}</span>
      {project && (
        <span className="flex items-center gap-1.5 text-[12.5px] text-lx-chrome-muted">
          <span className="size-1.5 rounded-full" style={{ background: project.color }} />{project.name}
        </span>
      )}
      {day && <span className="text-[12.5px] text-lx-chrome-muted">{D.short(day)}</span>}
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
  const lx = useLx();
  const nav = useNav();
  const pathname = usePathname();
  const { createTask } = useLxActions();
  const t = D.today();
  const projectFromPage = pathname.startsWith("/project/") ? pathname.split("/")[2] : undefined;
  const [title, setTitle] = useState("");
  const [day, setDay] = useState<string | undefined>(pathname.startsWith("/today") ? nav.planDay : projectFromPage ? undefined : t);
  const [projectId, setProjectId] = useState<string | undefined>(projectFromPage);
  const [priority, setPriority] = useState<Priority>("p3");
  const [saving, setSaving] = useState(false);
  const days: { label: string; value?: string; icon: ReactNode }[] = [
    { label: "Inbox", value: undefined, icon: <IoFileTrayOutline /> },
    { label: "Today", value: t, icon: <IoSunnyOutline /> },
    { label: "Tomorrow", value: D.addDays(t, 1), icon: <IoPartlySunnyOutline /> },
    { label: "Next week", value: D.addDays(t, 7), icon: <IoCalendarOutline /> },
  ];
  const project = lx.project(projectId);
  const close = () => nav.setComposerOpen(false);
  const add = async () => {
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      const id = await createTask({ title, day, projectId, priority });
      close();
      if (id) nav.openTask(id as string);
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/[0.28] animate-in fade-in duration-150" onClick={close} />
      <div className="relative -mt-[120px] w-[470px] rounded-2xl bg-lx-launcher p-4 animate-in fade-in zoom-in-[0.97] duration-150">
        <div className="flex items-center gap-2.5">
          <TaskMarker state="open" color={PRIORITY_RING[priority]} size={20} />
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") void add(); }}
            placeholder="New task" className="min-w-0 flex-1 bg-transparent text-[17px] font-semibold text-white outline-none placeholder:text-lx-chrome-muted" />
        </div>
        <div className="mt-3.5 flex gap-1.5">
          {days.map((d) => (
            <LauncherChip key={d.label} selected={day === d.value} icon={d.icon} onClick={() => setDay(d.value)}>{d.label}</LauncherChip>
          ))}
        </div>
        <div className="mt-3.5 flex items-center gap-1.5">
          <LxMenu align="start" trigger={
            <span><LauncherChip icon={project ? <ProjectGlyph icon={project.icon} className="size-3" style={{ color: project.color }} /> : <IoFolderOutline />}>{project?.name ?? "No project"}</LauncherChip></span>}>
            <LxMenuItem onClick={() => setProjectId(undefined)}>No project</LxMenuItem>
            <LxMenuSeparator />
            {lx.projects.map((p) => <LxMenuItem key={p._id} onClick={() => setProjectId(p._id)}>{p.name}</LxMenuItem>)}
          </LxMenu>
          <LxMenu align="start" trigger={
            <span><LauncherChip icon={<IoFlag style={{ color: PRIORITY_RING[priority] }} />}>{PRIORITY_LABEL[priority]}</LauncherChip></span>}>
            {(["p1", "p2", "p3", "p4"] as Priority[]).map((p) => <LxMenuItem key={p} onClick={() => setPriority(p)}>{PRIORITY_LABEL[p]}</LxMenuItem>)}
          </LxMenu>
          <div className="flex-1" />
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
