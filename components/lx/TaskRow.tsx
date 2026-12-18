"use client";

/**
 * Woday's task row, as on the Mac (Pages/TaskRow.swift): the priority ring,
 * the title, and one quiet meta line. Hover shows play and more in a flat
 * grey pill; the title fades out under it. Open rows keep their colour.
 */
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { IoEllipsisHorizontal, IoPlay, IoRepeat, IoCheckmarkCircleOutline, IoCloseCircleOutline, IoTrashOutline, IoOpenOutline, IoListOutline } from "react-icons/io5";
import { cn } from "@/lib/utils";
import { useLx, useLxActions, dayOf, startTime, isEvent, PRIORITY_LABEL, PRIORITY_RING, type Task, type Priority } from "@/lib/lx/data";
import { useNav } from "@/lib/lx/nav";
import * as D from "@/lib/lx/days";
import { CompletionCircle, TaskMarker, ringOf, ProjectChip, Tag, FloatingPill, PillIcon } from "@/components/lx/ui";
import { LxMenu, LxMenuItem, LxMenuSeparator, LxSubmenu } from "@/components/lx/menu";
import { startFocus } from "@/lib/focus-store";
import { useSettings } from "@/lib/settings";
import { useMarkMissed } from "@/components/tasks/outcome";
import { TaskOptionsBar, useDraftDefaults, type TaskDraft, type DraftDefaults } from "@/components/lx/TaskOptions";

/* ─── drag and drop ─── */

export const DRAG_TYPE = "text/lx-task";

export function dragTask(task: Task) {
  return {
    draggable: !isEvent(task) && task.status !== "done",
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.setData(DRAG_TYPE, task._id);
      e.dataTransfer.setData("text/plain", task._id);
      e.dataTransfer.effectAllowed = "move";
    },
  };
}

/** Props for a drop target; `targeted` lights it while a task hovers over it. */
export function useDropTarget(onDrop: (taskId: string) => void, enabled = true) {
  const [targeted, setTargeted] = useState(false);
  return {
    targeted,
    props: enabled ? {
      onDragOver: (e: DragEvent) => {
        if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (!targeted) setTargeted(true);
      },
      onDragLeave: (e: DragEvent) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setTargeted(false);
      },
      onDrop: (e: DragEvent) => {
        const id = e.dataTransfer.getData(DRAG_TYPE);
        setTargeted(false);
        if (id) { e.preventDefault(); onDrop(id); }
      },
    } : {},
  };
}

/* ─── menu ─── */

export function useStartFocus() {
  const { settings } = useSettings();
  return (task: Task) => startFocus({
    taskId: task._id, taskTitle: task.title,
    lengths: { focus: settings.pomodoro.workMin, short: settings.pomodoro.shortBreakMin, long: settings.pomodoro.longBreakMin, rounds: settings.pomodoro.roundsBeforeLongBreak },
  });
}

export function TaskMenuItems({ task }: { task: Task }) {
  const lx = useLx();
  const nav = useNav();
  const a = useLxActions();
  const focus = useStartFocus();
  const markMissed = useMarkMissed();
  const done = task.status === "done";
  const t = D.today();
  return (
    <>
      <LxMenuItem icon={<IoCheckmarkCircleOutline />} onClick={() => void a.toggleComplete(task)}>{done ? "Reopen" : "Complete"}</LxMenuItem>
      {!done && <LxMenuItem icon={<IoPlay />} onClick={() => focus(task)}>Start focus</LxMenuItem>}
      {!done && <LxMenuItem icon={<IoCloseCircleOutline />} onClick={() => void markMissed(task)}>Mark missed</LxMenuItem>}
      <LxMenuSeparator />
      <LxSubmenu label="Move to">
        <LxMenuItem onClick={() => void a.moveToDay(task, t)}>Today</LxMenuItem>
        <LxMenuItem onClick={() => void a.moveToDay(task, D.addDays(t, 1))}>Tomorrow</LxMenuItem>
        <LxMenuItem onClick={() => void a.moveToDay(task, D.addDays(t, 7))}>Next week</LxMenuItem>
      </LxSubmenu>
      <LxSubmenu label="Priority">
        {(["p1", "p2", "p3", "p4"] as Priority[]).map((p) => (
          <LxMenuItem key={p} onClick={() => void a.update(task, { priority: p })}>{PRIORITY_LABEL[p]}</LxMenuItem>
        ))}
      </LxSubmenu>
      {lx.projects.length > 0 && (
        <LxSubmenu label="Project">
          {lx.projects.map((p) => (
            <LxMenuItem key={p._id} onClick={() => void a.update(task, { projectId: p._id })}>{p.name}</LxMenuItem>
          ))}
          {task.projectId && (<><LxMenuSeparator /><LxMenuItem onClick={() => void a.update(task, { clearProjectId: true })}>No project</LxMenuItem></>)}
        </LxSubmenu>
      )}
      <LxMenuSeparator />
      <LxMenuItem icon={<IoOpenOutline />} onClick={() => nav.openTask(task._id)}>Open</LxMenuItem>
      <LxMenuItem icon={<IoTrashOutline />} destructive onClick={() => { if (nav.openTaskId === task._id) nav.openTask(null); void a.remove(task); }}>Delete</LxMenuItem>
    </>
  );
}

/* ─── row ─── */

export function TaskRow({ task, day, isRepeat = false, showsDate = true, showsProject = true, variant = "plain" }: {
  task: Task; day?: string; isRepeat?: boolean; showsDate?: boolean; showsProject?: boolean; variant?: "plain" | "card";
}) {
  const lx = useLx();
  const nav = useNav();
  const focus = useStartFocus();
  const [hovered, setHovered] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const card = variant === "card";
  const open = nav.openTaskId === task._id && !isRepeat;
  const done = task.status === "done";
  const shownDay = day ?? dayOf(task);
  const start = startTime(task);
  const project = showsProject ? lx.project(task.projectId) : undefined;
  const subtasks = lx.subtasks.get(task._id) ?? [];
  const due = !done && !isEvent(task) && !!shownDay && shownDay <= D.today();
  // "Highlight tasks due within": a date coming up this soon turns amber.
  const withinDays = useSettings().settings.dueDates.indicatorWithinDays;
  const soon = !done && !isEvent(task) && !!shownDay && shownDay > D.today() && D.daysBetween(D.today(), shownDay) <= withinDays;
  const hasMeta = (showsDate && !!shownDay) || !!start || !!task.recurrence || subtasks.length > 0 || !!project;
  // Plain rows highlight on hover and when open; cards keep their colour.
  const fill = card ? (hovered ? "var(--color-lx-pill)" : "var(--color-lx-card)") : open ? "var(--color-lx-pill)" : hovered ? "var(--color-lx-row-hover)" : "transparent";
  const hoverFill = card ? "var(--color-lx-pill)" : open ? "var(--color-lx-pill)" : "var(--color-lx-row-hover)";
  const showControls = (hovered || menuOpen) && !isRepeat;

  return (
    <div
      {...(isRepeat ? {} : dragTask(task))}
      data-task-id={task._id}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => nav.openTask(task._id)}
      className={cn("group relative flex cursor-default items-start gap-2.5 rounded-xl transition-colors", card ? "px-3 py-2.5" : "px-2 py-[7px]")}
      style={{ background: fill }}
    >
      <div className="pt-px">
        {isRepeat
          ? <span className="flex size-[22px] items-center justify-center" title="A later date of a repeating task"><TaskMarker state="repeat" color={ringOf(task)} /></span>
          : <CompletionCircle task={task} />}
      </div>
      <div className="min-w-0 flex-1">
        <div className={cn("line-clamp-3 text-[14.5px] font-medium leading-[1.35]", done ? "text-lx-muted line-through decoration-lx-muted" : "text-lx-ink")}>
          {task.title}
        </div>
        {hasMeta && (
          <div className="mt-[3px] flex flex-wrap items-center gap-1.5">
            {task.recurrence && <IoRepeat className="size-3 text-lx-muted" title="Repeats" />}
            {showsDate && shownDay && (
              <span className={cn("text-[12.5px]", due && !start && shownDay < D.today() ? "text-lx-due" : soon ? "text-[#E7A42B]" : "text-lx-muted")}>{D.subtitle(shownDay)}</span>
            )}
            {start && <span className={cn("text-[12.5px]", due ? "font-medium text-lx-due" : "text-lx-muted")}>{D.formatTime(start)}</span>}
            {subtasks.length > 0 && (
              <Tag text={`${subtasks.filter((s) => s.status === "done").length}/${subtasks.length}`} icon={<IoListOutline />} />
            )}
            {project && <ProjectChip project={project} />}
          </div>
        )}
      </div>

      {!isRepeat && (
        <div
          className={cn("absolute right-0 top-0 flex items-center transition-opacity", showControls ? "opacity-100" : "pointer-events-none opacity-0")}
          style={{ paddingTop: card ? 5 : 3, paddingBottom: card ? 5 : 3, paddingRight: card ? 8 : 6 }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* The title fades out under the pill instead of being cut mid-letter. */}
          <div className="absolute inset-y-0 -left-8 right-0 rounded-tr-xl" style={{ background: `linear-gradient(to right, transparent, ${hoverFill} 32px)` }} />
          <FloatingPill className="relative p-[2px]">
            {!done && <PillIcon label="Start focus" size={24} onClick={() => focus(task)}><IoPlay className="!size-[10px]" /></PillIcon>}
            <RowMenu task={task} onOpenChange={setMenuOpen} />
          </FloatingPill>
        </div>
      )}
    </div>
  );
}

function RowMenu({ task, onOpenChange }: { task: Task; onOpenChange: (v: boolean) => void }) {
  return (
    <LxMenu onOpenChange={onOpenChange} trigger={<PillIcon label="More" size={24}><IoEllipsisHorizontal /></PillIcon>}>
      <TaskMenuItems task={task} />
    </LxMenu>
  );
}

/* ─── new task ─── */

/**
 * "New task": an empty ring and a field; Enter files the task and keeps
 * typing. While it is in use, the options bar under it sets the date, time,
 * priority, project and repeat; they start from where the row sits.
 */
export function NewTaskRow({ placeholder = "New task", onCreate, autoFocus, defaults }: {
  placeholder?: string; onCreate: (title: string, draft: TaskDraft) => Promise<unknown> | void; autoFocus?: boolean; defaults?: DraftDefaults;
}) {
  const fresh = useDraftDefaults();
  const [text, setText] = useState("");
  // The options the user changed; null follows the row's defaults.
  const [custom, setCustom] = useState<TaskDraft | null>(null);
  const [focused, setFocused] = useState(false);
  const [engaged, setEngaged] = useState(false);
  const draft = custom ?? fresh(defaults);
  const expanded = focused || engaged || text.length > 0 || custom != null;
  const row = useRef<HTMLDivElement>(null);
  // A click anywhere else, outside the bar's own menus and pickers, lets it close.
  useEffect(() => {
    if (!engaged) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement;
      if (row.current?.contains(target) || target.closest('[role="menu"], [role="dialog"]')) return;
      setEngaged(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [engaged]);
  const reset = (input?: HTMLInputElement) => { setText(""); setCustom(null); setEngaged(false); input?.blur(); };
  return (
    <div ref={row} className="px-2 py-[7px]"
      // A menu or picker opened from the bar keeps it open until it is done with.
      onPointerDownCapture={(e) => { if ((e.target as HTMLElement).closest("[data-options]")) setEngaged(true); }}>
      <div className="flex items-center gap-2.5">
        <span className="flex size-[22px] items-center justify-center">
          <span className="size-[19px] rounded-full border-[1.6px]" style={{ borderColor: expanded ? PRIORITY_RING[draft.priority] : "#CBCBC9" }} />
        </span>
        <input
          value={text}
          autoFocus={autoFocus}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => { setFocused(true); setEngaged(false); }}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && text.trim()) {
              const title = text;
              const chosen = draft;
              setText(""); setCustom(null);
              void onCreate(title, chosen);
            }
            if (e.key === "Escape") reset(e.target as HTMLInputElement);
          }}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent text-[14.5px] font-medium text-lx-ink outline-none placeholder:text-[#9A9A98]"
        />
      </div>
      {expanded && (
        <div data-options className="mt-1.5 pl-8 animate-in fade-in duration-150">
          <TaskOptionsBar draft={draft} onChange={setCustom} />
        </div>
      )}
    </div>
  );
}

export function DropZone({ onDrop, enabled = true, className, children, activeClass = "bg-lx-accent/[0.06]" }: {
  onDrop: (id: string) => void; enabled?: boolean; className?: string; children: ReactNode; activeClass?: string;
}) {
  const { targeted, props } = useDropTarget(onDrop, enabled);
  return <div {...props} className={cn(className, targeted && activeClass)}>{children}</div>;
}
