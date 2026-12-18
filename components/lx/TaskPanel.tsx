"use client";

/**
 * The open task in the side panel (Task/TaskDetailView.swift): play, more and
 * close float in a flat grey pill over a progressive blur; the circle sits by
 * the title; pastel badges for date, priority and project; the note; subtasks;
 * connections; and Activity, folded until asked for.
 */
import { useEffect, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { Popover } from "@base-ui/react/popover";
import {
  IoAdd, IoCalendarOutline, IoChevronForward, IoClose, IoEllipsisHorizontal, IoFlag, IoLocationOutline, IoPause, IoPlay,
  IoStop, IoFileTrayOutline, IoChevronBack, IoTimeOutline,
} from "react-icons/io5";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { cn } from "@/lib/utils";
import { useLx, useLxActions, dayOf, startTime, isEvent, PRIORITY_LABEL, PRIORITY_RING, STATUS_LABEL, type Task, type Priority } from "@/lib/lx/data";
import { useNav } from "@/lib/lx/nav";
import * as D from "@/lib/lx/days";
import { CompletionCircle, Tag, ProjectChip, FloatingPill, PillIcon, ProgressiveBlur, PillButton, TAG_GREY } from "@/components/lx/ui";
import { LxMenu, LxMenuItem, LxMenuSeparator, LxSubmenu } from "@/components/lx/menu";
import { TaskMenuItems, useStartFocus } from "@/components/lx/TaskRow";
import { MarkdownEditor } from "@/components/editor/MarkdownEditor";
import { TaskConnections, TaskActivity } from "@/components/task-detail/TaskStory";
import { useFocusSession, pauseFocus, resumeFocus, stopFocus } from "@/lib/focus-store";

export function TaskPanel({ taskId }: { taskId: string }) {
  const task = useQuery(api.tasks.getById, { id: taskId as Id<"tasks"> });
  const nav = useNav();
  if (task === undefined) return null;
  if (task === null) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-[13.5px] text-lx-muted">
        This task is gone.
        <PillButton onClick={() => nav.openTask(null)}>Close</PillButton>
      </div>
    );
  }
  return <Detail key={task._id} task={task} />;
}

function Detail({ task }: { task: Task }) {
  const nav = useNav();
  const a = useLxActions();
  const focus = useStartFocus();
  const session = useFocusSession();
  const [title, setTitle] = useState(task.title);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const focusingThis = session?.taskId === task._id;

  // Pick up edits made elsewhere unless this pane holds unsaved typing.
  const lastTitle = useRef(task.title);
  useEffect(() => {
    if (title === lastTitle.current) setTitle(task.title);
    lastTitle.current = task.title;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.title]);
  useEffect(() => {
    const id = setTimeout(() => {
      const t = title.trim();
      if (t && t !== task.title) void a.update(task, { title: t });
    }, 700);
    return () => clearTimeout(id);
  }, [title, task, a]);
  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = el.scrollHeight + "px";
  }, [title]);

  return (
    <div className="relative h-full">
      <ProgressiveBlur height={50} />
      <FloatingPill className="absolute right-3 top-3 z-20">
        {focusingThis ? (
          <>
            <PillIcon label={session?.running ? "Pause focus" : "Resume focus"} onClick={() => (session?.running ? pauseFocus() : resumeFocus())}>
              {session?.running ? <IoPause className="!size-[11px]" /> : <IoPlay className="!size-[11px]" />}
            </PillIcon>
            <PillIcon label="Stop focus" onClick={() => stopFocus()}><IoStop className="!size-[11px]" /></PillIcon>
          </>
        ) : task.status !== "done" && (
          <PillIcon label="Start focus on this task" onClick={() => focus(task)}><IoPlay className="!size-[11px]" /></PillIcon>
        )}
        <LxMenu trigger={<PillIcon label="Task actions"><IoEllipsisHorizontal /></PillIcon>}>
          <TaskMenuItems task={task} />
        </LxMenu>
        <PillIcon label="Close" onClick={() => nav.openTask(null)}><IoClose className="!size-[15px]" /></PillIcon>
      </FloatingPill>

      <div className="lx-scroll h-full overflow-y-auto px-5 pb-6 pt-[50px]">
        <div className="flex items-start gap-2.5">
          <div className="pt-1"><CompletionCircle task={task} size={22} /></div>
          <textarea
            ref={titleRef}
            value={title}
            rows={1}
            onChange={(e) => setTitle(e.target.value.replace(/\n/g, " "))}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); } }}
            className={cn("min-w-0 flex-1 resize-none bg-transparent text-[24px] font-bold leading-tight outline-none", task.status === "done" ? "text-lx-muted" : "text-lx-ink")}
          />
        </div>
        <div className="mt-3"><Badges task={task} /></div>

        <div className="mt-5">
          <MarkdownEditor
            docKey={task._id}
            value={task.description ?? ""}
            onCommit={(md) => {
              if (md === (task.description ?? "")) return;
              void a.update(task, md ? { description: md } : { clearDescription: true });
            }}
            placeholder="Write a note. Type @ or [[ to link a task or note, # and a number for a task."
            className="lx-note text-[14px] text-lx-ink"
          />
        </div>

        <Subtasks task={task} />
        <div className="mt-5"><TaskConnections task={task} /></div>
        <ActivityFold task={task} />
      </div>
    </div>
  );
}

/* ─── badges ─── */

function Badges({ task }: { task: Task }) {
  const lx = useLx();
  const a = useLxActions();
  const project = lx.project(task.projectId);
  const p = (task.priority ?? "p4") as Priority;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <DateBadge task={task} />
      {task.status !== "todo" && task.status !== "done" && (
        <LxMenu align="start" trigger={<button type="button" className="outline-none"><Tag size="regular" tint="#4187FA" text={STATUS_LABEL[task.status]} /></button>}>
          {(["todo", "planned", "in_progress", "review"] as Task["status"][]).map((s) => (
            <LxMenuItem key={s} onClick={() => void a.update(task, { status: s })}>{STATUS_LABEL[s]}</LxMenuItem>
          ))}
        </LxMenu>
      )}
      {p !== "p4" && (
        <LxMenu align="start" trigger={<button type="button" className="outline-none"><Tag size="regular" tint={PRIORITY_RING[p]} icon={<IoFlag />} text={PRIORITY_LABEL[p]} /></button>}>
          {(["p1", "p2", "p3", "p4"] as Priority[]).map((x) => <LxMenuItem key={x} onClick={() => void a.update(task, { priority: x })}>{PRIORITY_LABEL[x]}</LxMenuItem>)}
        </LxMenu>
      )}
      {project && (
        <LxMenu align="start" trigger={<button type="button" className="outline-none"><ProjectChip project={project} size="regular" /></button>}>
          {lx.projects.map((x) => <LxMenuItem key={x._id} onClick={() => void a.update(task, { projectId: x._id })}>{x.name}</LxMenuItem>)}
          <LxMenuSeparator />
          <LxMenuItem onClick={() => void a.update(task, { clearProjectId: true })}>No project</LxMenuItem>
        </LxMenu>
      )}
      {task.location && <Tag size="regular" icon={<IoLocationOutline />} text={task.location} />}
      {isEvent(task) && <Tag size="regular" icon={<IoCalendarOutline />} text="Google Calendar" />}
      {task.number != null && <Tag size="regular" text={`#${task.number}`} />}
      <LxMenu align="start" trigger={
        <button type="button" aria-label="Add" title="Add"
          className="flex size-[26px] items-center justify-center rounded-full border border-dashed border-[#CBCBC9] text-lx-secondary outline-none hover:bg-lx-pill">
          <IoAdd className="size-3.5" />
        </button>}>
        <LxSubmenu label="Status">
          {(["todo", "planned", "in_progress", "review"] as Task["status"][]).map((s) => (
            <LxMenuItem key={s} onClick={() => void a.update(task, { status: s })}>{STATUS_LABEL[s]}</LxMenuItem>
          ))}
        </LxSubmenu>
        <LxSubmenu label="Priority">
          {(["p1", "p2", "p3", "p4"] as Priority[]).map((x) => <LxMenuItem key={x} onClick={() => void a.update(task, { priority: x })}>{PRIORITY_LABEL[x]}</LxMenuItem>)}
        </LxSubmenu>
        {lx.projects.length > 0 && (
          <LxSubmenu label="Move to">
            {lx.projects.map((x) => <LxMenuItem key={x._id} onClick={() => void a.update(task, { projectId: x._id })}>{x.name}</LxMenuItem>)}
          </LxSubmenu>
        )}
      </LxMenu>
    </div>
  );
}

function dateText(task: Task, day: string) {
  const start = startTime(task);
  const name = D.subtitle(day);
  if (!start) return name;
  const end = task.scheduledEndTime;
  return end ? `${name}, ${D.formatTime(start)} to ${D.formatTime(end)}` : `${name}, ${D.formatTime(start)}`;
}

function DateBadge({ task }: { task: Task }) {
  const a = useLxActions();
  const [open, setOpen] = useState(false);
  const day = dayOf(task);
  const t = D.today();
  const due = !!day && task.status !== "done" && !isEvent(task) && day <= t;
  const pick = (d: string) => { setOpen(false); void a.moveToDay(task, d); };
  const label = day
    ? <Tag size="regular" tint={due ? "#ED5540" : TAG_GREY} icon={<IoCalendarOutline />} text={dateText(task, day)} />
    : <Tag size="regular" icon={<IoFileTrayOutline />} text="No date" />;
  if (isEvent(task)) return label;
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger render={<button type="button" className="outline-none">{label}</button>} />
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-[70]">
          <Popover.Popup className="lx w-[262px] rounded-xl border border-lx-border bg-white p-3 outline-none">
            <div className="flex gap-1.5">
              <PillButton onClick={() => pick(t)}>Today</PillButton>
              <PillButton onClick={() => pick(D.addDays(t, 1))}>Tomorrow</PillButton>
              <PillButton onClick={() => pick(D.addDays(t, 7))}>Next week</PillButton>
            </div>
            <div className="mt-2.5"><MiniCalendar selection={day ?? t} onPick={pick} /></div>
            {day && (
              <div className="mt-2.5 flex gap-1.5">
                {startTime(task) && <PillButton icon={<IoTimeOutline />} onClick={() => { setOpen(false); void a.clearTime(task); }}>Remove time</PillButton>}
                <PillButton icon={<IoFileTrayOutline />} onClick={() => { setOpen(false); void a.clearDay(task); }}>No date</PillButton>
              </div>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Six weeks of the month: today in the accent, the picked day washed grey, dots on busy days. */
export function MiniCalendar({ selection, onPick, showsToday = false }: { selection: string; onPick: (d: string) => void; showsToday?: boolean }) {
  const lx = useLx();
  const [month, setMonth] = useState(D.monthStart(selection));
  const t = D.today();
  const days = D.range(D.weekStart(month), 42);
  const title = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(D.dateOf(month));
  return (
    <div>
      <div className="flex items-center pl-1">
        <span className="flex-1 text-[13px] font-semibold text-lx-ink">{title}</span>
        <button type="button" aria-label="Previous month" onClick={() => setMonth(D.addMonths(month, -1))} className="flex size-6 items-center justify-center rounded-md text-lx-secondary hover:bg-lx-pill"><IoChevronBack className="size-3" /></button>
        <button type="button" aria-label="Next month" onClick={() => setMonth(D.addMonths(month, 1))} className="flex size-6 items-center justify-center rounded-md text-lx-secondary hover:bg-lx-pill"><IoChevronForward className="size-3" /></button>
      </div>
      <div className="mt-1 grid grid-cols-7">
        {["M", "T", "W", "T", "F", "S", "S"].map((l, i) => <div key={i} className="flex h-[18px] items-center justify-center text-[10px] font-medium text-lx-muted">{l}</div>)}
        {days.map((d) => {
          const inMonth = d.slice(0, 7) === month.slice(0, 7);
          const picked = d === selection;
          const isToday = d === t;
          const busy = (lx.byDay.get(d) ?? []).length > 0;
          return (
            <button key={d} type="button" onClick={() => onPick(d)}
              className={cn("relative flex h-[26px] flex-col items-center justify-center rounded-md text-[11.5px] outline-none hover:bg-lx-pill", picked && "bg-lx-pill")}>
              <span className={cn(isToday || picked ? "font-bold" : "", isToday ? "text-lx-accent" : inMonth ? "text-lx-ink/90" : "text-lx-muted/60")}>{D.dayNumber(d)}</span>
              {busy && <span className="absolute bottom-[2px] size-[3px] rounded-full bg-lx-muted" />}
            </button>
          );
        })}
      </div>
      {showsToday && (
        <div className="mt-1 flex justify-end"><PillButton onClick={() => onPick(t)}>Today</PillButton></div>
      )}
    </div>
  );
}

/* ─── subtasks and activity ─── */

function Subtasks({ task }: { task: Task }) {
  const subs = useQuery(api.tasks.getSubtasks, { parentTaskId: task._id } as never) as Task[] | undefined;
  const a = useLxActions();
  const [draft, setDraft] = useState("");
  return (
    <div className="mt-6">
      <div className="mb-1 text-[13px] font-semibold text-lx-muted">Subtasks</div>
      {(subs ?? []).map((s) => (
        <div key={s._id} className="flex items-center gap-2.5 py-1">
          <CompletionCircle task={s} size={16} />
          <span className={cn("text-[14px]", s.status === "done" ? "text-lx-muted line-through" : "text-lx-ink")}>{s.title}</span>
        </div>
      ))}
      <div className="flex items-center gap-2.5 py-1">
        <IoAdd className="ml-[3px] size-3.5 text-lx-muted" />
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add subtask"
          onKeyDown={(e) => {
            if (e.key === "Enter" && draft.trim()) {
              void a.createTask({ title: draft, parentTaskId: task._id, projectId: task.projectId, day: task.projectId ? undefined : dayOf(task) });
              setDraft("");
            }
          }}
          className="min-w-0 flex-1 bg-transparent text-[14px] text-lx-ink outline-none placeholder:text-lx-ink" />
      </div>
    </div>
  );
}

function ActivityFold({ task }: { task: Task }) {
  const [open, setOpen] = useState(false);
  const history = useQuery(api.tasks.history, { id: task._id });
  return (
    <div className="mt-5">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex items-center gap-1.5 text-[13px] font-semibold text-lx-muted outline-none">
        <IoChevronForward className={cn("size-3 transition-transform", open && "rotate-90")} />
        Activity {history && history.length > 0 && <span className="font-medium">{history.length}</span>}
      </button>
      {open && <div className="mt-2"><TaskActivity task={task} /></div>}
    </div>
  );
}
