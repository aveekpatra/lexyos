"use client";

/**
 * Tasks, and a project's page (Pages/TaskListPage.swift): every open task
 * grouped by due date (Inbox, Overdue, Today, Tomorrow, the days ahead,
 * Later), or by status, priority or project. A list by default; the board is
 * one click away. Dropping a task on a group gives it that group's value.
 */
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import { IoChevronDown, IoEllipsisHorizontal, IoListOutline } from "react-icons/io5";
import { BsLayoutThreeColumns } from "react-icons/bs";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { cn } from "@/lib/utils";
import { useLx, useLxActions, dayOf, PRIORITY_LABEL, PRIORITY_RING, STATUS_LABEL, type Task, type Priority, type Project } from "@/lib/lx/data";
import * as D from "@/lib/lx/days";
import { PageHeader, PillButton, RoundIconButton, IconSegments, EmptyState } from "@/components/lx/ui";
import { TaskRow, NewTaskRow, useDropTarget } from "@/components/lx/TaskRow";
import { useCreateFromDraft, type DraftDefaults, type TaskDraft } from "@/components/lx/TaskOptions";
import { useSettings } from "@/lib/settings";
import { LxMenu, LxMenuCheck, LxMenuRadio, LxMenuSeparator } from "@/components/lx/menu";
import { ProjectModal, ConfirmModal } from "@/components/lx/modal";
import { ProjectMenuItems } from "@/components/lx/Shell";
import { ProjectGlyph } from "@/components/ui/project-glyph";
import { usePersisted } from "@/components/lx/pages/prefs";

type Grouping = "Due date" | "Status" | "Priority" | "Project";
type Layout = "list" | "board";

type Kind =
  | { type: "inbox" } | { type: "day"; day: string } | { type: "status"; status: Task["status"] }
  | { type: "column"; columnId: string; status?: Task["status"] } | { type: "priority"; priority: Priority }
  | { type: "project"; projectId?: string } | { type: "done" } | { type: "none" };

interface Group { id: string; title: string; tint?: string; tasks: Task[]; kind: Kind; alwaysShown?: boolean }

const DEFAULT_COLUMNS = [
  { id: "todo", name: "To do", status: "todo" as const },
  { id: "planned", name: "Planned", status: "planned" as const },
  { id: "in_progress", name: "In progress", status: "in_progress" as const },
  { id: "review", name: "Waiting", status: "review" as const },
];

export function TaskListPage({ projectId }: { projectId?: string }) {
  const lx = useLx();
  const router = useRouter();
  const removeProject = useConvexRemove();
  const project = lx.project(projectId);
  const scope = projectId ? "project" : "tasks";
  const [groupingRaw, setGrouping] = usePersisted<Grouping>(`lx.${scope}.grouping`, "Due date");
  const [layout, setLayout] = usePersisted<Layout>(`lx.${scope}.layout`, "list");
  const [showDone, setShowDone] = usePersisted<boolean>(`lx.${scope}.showDone`, false);
  const [folded, setFolded] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [since] = useState(() => Date.now() - 14 * 86_400_000);
  const grouping: Grouping = projectId && groupingRaw === "Project" ? "Due date" : groupingRaw;

  const doneProject = useQuery(api.tasks.list, showDone && projectId ? { projectId: projectId as Id<"projects">, status: "done" } : "skip") as Task[] | undefined;
  const doneAll = useQuery(api.tasks.list, showDone && !projectId ? { status: "done" } : "skip") as Task[] | undefined;

  const tasks = lx.open.filter((x) => !projectId || x.projectId === projectId);
  let groups: Group[] =
    grouping === "Due date" ? dueGroups(tasks, !projectId)
      : grouping === "Status" ? statusGroups(tasks, project)
        : grouping === "Priority" ? priorityGroups(tasks)
          : projectGroups(tasks, lx.projects, (id) => lx.project(id));
  if (showDone) {
    const done = (projectId ? doneProject ?? [] : (doneAll ?? []).filter((x) => (x.completedAt ?? 0) >= since && x.source !== "google_calendar"))
      .filter((x) => !x.parentTaskId)
      .sort((x, y) => (y.completedAt ?? 0) - (x.completedAt ?? 0));
    if (done.length) groups = [...groups, { id: "done", title: "Done", tasks: done, kind: { type: "done" } }];
  }
  const openCount = groups.filter((g) => g.id !== "done").reduce((n, g) => n + g.tasks.length, 0);

  if (projectId && lx.loaded && !project) return <EmptyState title="Project not found" subtitle="It may have been archived or deleted." />;

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title={project?.name ?? "Tasks"}
        subtitle={openCount === 1 ? "1 open task" : `${openCount} open tasks`}
        leading={project && <ProjectGlyph icon={project.icon} className="size-6" style={{ color: project.color }} />}
      >
        <LxMenu trigger={<PillButton chevron>{grouping}</PillButton>}>
          <LxMenuRadio label="Group by" value={grouping} onChange={setGrouping}
            options={(["Due date", "Status", "Priority", "Project"] as Grouping[]).filter((g) => !projectId || g !== "Project")} />
        </LxMenu>
        <IconSegments value={layout} onChange={setLayout} options={[
          { value: "list", icon: <IoListOutline />, label: "List" },
          { value: "board", icon: <BsLayoutThreeColumns />, label: "Board" },
        ]} />
        <LxMenu trigger={<RoundIconButton label="More"><IoEllipsisHorizontal /></RoundIconButton>}>
          <LxMenuCheck checked={showDone} onChange={setShowDone}>Show Completed Tasks</LxMenuCheck>
          {project && (
            <>
              <LxMenuSeparator />
              <ProjectMenuItems project={project} showOpen={false} onEdit={() => setEditing(true)} onDelete={() => setDeleting(true)} />
            </>
          )}
        </LxMenu>
      </PageHeader>

      {!lx.loaded ? null : layout === "list" ? (
        <div className="lx-scroll min-h-0 flex-1 overflow-y-auto px-[26px] pb-7 pt-1">
          {groups.map((g, i) => (
            <div key={g.id}>
              <GroupSection group={g} projectId={projectId} folded={folded.has(g.id)}
                onFold={() => setFolded((f) => { const n = new Set(f); if (n.has(g.id)) n.delete(g.id); else n.add(g.id); return n; })} />
              {i < groups.length - 1 && <div className="my-3.5 h-px bg-black/[0.07]" />}
            </div>
          ))}
          {groups.length === 0 && <EmptyState title="Nothing to do" subtitle="New tasks you add show up here." />}
        </div>
      ) : (
        <div className="lx-scroll flex min-h-0 flex-1 overflow-x-auto pl-[18px]">
          {groups.map((g) => <GroupColumn key={g.id} group={g} projectId={projectId} />)}
        </div>
      )}

      {project && (
        <>
          <ProjectModal open={editing} onClose={() => setEditing(false)} project={project} />
          <ConfirmModal open={deleting} onClose={() => setDeleting(false)} title={`Delete ${project.name}?`}
            message="Its tasks are kept and moved to the Inbox with no project. This cannot be undone." action="Delete project"
            onConfirm={async () => { router.push("/today"); await removeProject({ id: project._id }); }} />
        </>
      )}
    </div>
  );
}

function useConvexRemove() { return useMutation(api.projects.remove); }

/* ─── groups ─── */

function dueGroups(tasks: Task[], tasksPage: boolean): Group[] {
  const t = D.today();
  const horizon = D.addDays(t, 6);
  const inbox: Task[] = [], overdue: Task[] = [], later: Task[] = [];
  const byDay = new Map<string, Task[]>();
  for (const task of tasks) {
    const day = dayOf(task);
    if (!day) { inbox.push(task); continue; }
    if (day < t) overdue.push(task);
    else if (day > horizon) later.push(task);
    else byDay.set(day, [...(byDay.get(day) ?? []), task]);
  }
  const out: Group[] = [{ id: "inbox", title: "Inbox", tasks: inbox.sort((x, y) => x.sortOrder - y.sortOrder), kind: { type: "inbox" }, alwaysShown: true }];
  if (overdue.length) out.push({ id: "overdue", title: "Overdue", tint: "var(--color-lx-due)", tasks: overdue, kind: { type: "none" } });
  for (let i = 0; i <= 6; i++) {
    const day = D.addDays(t, i);
    const list = byDay.get(day) ?? [];
    if (i >= 2 && list.length === 0) continue;
    out.push({
      id: `day-${day}`, title: i < 2 ? D.heading(day) : D.subtitle(day), tint: i === 0 ? "var(--color-lx-accent)" : undefined,
      tasks: list, kind: { type: "day", day }, alwaysShown: i === 0 && tasksPage,
    });
  }
  if (later.length) out.push({ id: "later", title: "Later", tasks: later, kind: { type: "none" } });
  return out.filter((g) => g.alwaysShown || g.tasks.length > 0);
}

function statusGroups(tasks: Task[], project?: Project): Group[] {
  if (project) {
    const columns = (project.columns ?? DEFAULT_COLUMNS).filter((c) => c.status !== "done");
    const first = columns[0]?.id;
    return columns.map((c) => ({
      id: `col-${c.id}`, title: c.name, alwaysShown: true, kind: { type: "column", columnId: c.id, status: c.status } as Kind,
      tasks: tasks.filter((x) => (x.columnId ?? columns.find((cc) => cc.status === x.status)?.id ?? first) === c.id),
    }));
  }
  return (["todo", "planned", "in_progress", "review"] as Task["status"][]).map((s) => ({
    id: `status-${s}`, title: STATUS_LABEL[s], tasks: tasks.filter((x) => x.status === s), kind: { type: "status", status: s } as Kind, alwaysShown: s === "todo",
  })).filter((g) => g.alwaysShown || g.tasks.length > 0);
}

function priorityGroups(tasks: Task[]): Group[] {
  return (["p1", "p2", "p3", "p4"] as Priority[]).map((p) => ({
    id: `p-${p}`, title: PRIORITY_LABEL[p], tint: p === "p4" ? undefined : PRIORITY_RING[p], tasks: tasks.filter((x) => (x.priority ?? "p4") === p), kind: { type: "priority", priority: p } as Kind,
  })).filter((g) => g.tasks.length > 0);
}

function projectGroups(tasks: Task[], projects: Project[], find: (id?: string) => Project | undefined): Group[] {
  const out: Group[] = projects.map((p) => ({ id: `proj-${p._id}`, title: p.name, tasks: tasks.filter((x) => x.projectId === p._id), kind: { type: "project", projectId: p._id } as Kind }))
    .filter((g) => g.tasks.length > 0);
  const loose = tasks.filter((x) => !x.projectId || !find(x.projectId));
  if (loose.length) out.push({ id: "proj-none", title: "No project", tasks: loose, kind: { type: "project" } });
  return out;
}

function useGroupActions(group: Group, projectId?: string) {
  const lx = useLx();
  const a = useLxActions();
  const createFromDraft = useCreateFromDraft();
  const k = group.kind;
  const accepts = k.type !== "done" && k.type !== "none";
  const drop = (id: string) => {
    const task = lx.task(id);
    if (!task || task.source === "google_calendar") return;
    switch (k.type) {
      case "inbox": void a.clearDay(task); break;
      case "day": void a.moveToDay(task, k.day); break;
      case "status": void a.update(task, { status: k.status }); break;
      case "column": void a.update(task, { columnId: k.columnId, ...(k.status ? { status: k.status } : {}) }); break;
      case "priority": void a.update(task, { priority: k.priority }); break;
      case "project": void a.update(task, k.projectId ? { projectId: k.projectId } : { clearProjectId: true }); break;
    }
  };
  // What a task added here starts with: the group's day, priority or project.
  const defaults: DraftDefaults =
    k.type === "day" ? { day: k.day, projectId }
    : k.type === "priority" ? { priority: k.priority, projectId }
    : k.type === "project" ? { projectId: k.projectId ?? undefined }
    : { projectId };
  // The options chosen win; a status or board column comes from the group.
  const create = (title: string, draft: TaskDraft) => {
    switch (k.type) {
      case "status": return createFromDraft(title, draft, { status: k.status });
      case "column": return createFromDraft(title, draft, { status: k.status, columnId: k.columnId });
      default: return createFromDraft(title, draft);
    }
  };
  const addOnTop = useSettings().settings.general.newTaskPosition === "top";
  return { accepts, drop, create, defaults, addOnTop };
}

function GroupSection({ group, projectId, folded, onFold }: { group: Group; projectId?: string; folded: boolean; onFold: () => void }) {
  const { accepts, drop, create, defaults, addOnTop } = useGroupActions(group, projectId);
  const addRow = !folded && accepts && <NewTaskRow placeholder="Add task" defaults={defaults} onCreate={create} />;
  const target = useDropTarget(drop, accepts);
  const showsDate = group.kind.type !== "day" && group.kind.type !== "inbox";
  return (
    <div {...target.props} className={cn("flex items-start gap-4 rounded-[14px] p-1.5", target.targeted && "bg-lx-accent/[0.06]")}>
      <button type="button" onClick={onFold} className="flex w-[150px] shrink-0 items-start gap-1.5 pt-[5px] text-left outline-none">
        <span className="flex h-6 w-3 items-center"><IoChevronDown className={cn("size-2.5 text-lx-muted transition-transform", folded && "-rotate-90")} /></span>
        <span className="min-w-0">
          <span className="line-clamp-2 block text-[19px] font-bold leading-tight" style={{ color: group.tint ?? "var(--color-lx-ink)" }}>{group.title}</span>
          <span className="text-[12.5px] text-lx-muted">{group.tasks.length === 1 ? "1 task" : `${group.tasks.length} tasks`}</span>
        </span>
      </button>
      <div className="min-w-0 flex-1 space-y-px">
        {addOnTop && addRow}
        {!folded && group.tasks.map((task) => (
          <TaskRow key={task._id} task={task} showsDate={showsDate} showsProject={group.kind.type !== "project" && !projectId} />
        ))}
        {!addOnTop && addRow}
      </div>
    </div>
  );
}

function GroupColumn({ group, projectId }: { group: Group; projectId?: string }) {
  const { accepts, drop, create, defaults, addOnTop } = useGroupActions(group, projectId);
  const addRow = accepts && <NewTaskRow placeholder="Add task" defaults={defaults} onCreate={create} />;
  const target = useDropTarget(drop, accepts);
  const showsDate = group.kind.type !== "day" && group.kind.type !== "inbox";
  return (
    <div {...target.props} className={cn("flex w-[280px] shrink-0 flex-col border-r border-black/[0.07] px-2.5 pt-1", target.targeted && "bg-lx-accent/[0.05]", group.id === "done" && "opacity-75")}>
      <div className="flex items-baseline gap-1.5 px-1 pb-2">
        <span className="truncate text-[17px] font-bold" style={{ color: group.tint ?? "var(--color-lx-ink)" }}>{group.title}</span>
        <span className="flex-1" />
        <span className="text-[12.5px] font-medium text-lx-muted">{group.tasks.length}</span>
      </div>
      <div className="lx-noscroll min-h-0 flex-1 space-y-2 overflow-y-auto pb-5">
        {addOnTop && addRow}
        {group.tasks.map((task) => <TaskRow key={task._id} task={task} showsDate={showsDate} showsProject={!projectId} variant="card" />)}
        {!addOnTop && addRow}
      </div>
    </div>
  );
}
