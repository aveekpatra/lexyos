"use client";

/**
 * One subscription for the whole shell: open tasks and projects, indexed the
 * way the Mac app indexes them (by day, overdue, undated, per project), plus
 * the writes every page uses. Same rules as the Mac (LexyosStore):
 * - a task's day is its dueDate, else its scheduledDate;
 * - overdue is open, dated before today, and not a Google Calendar event;
 * - the Inbox is open, undated, and not a Google Calendar event.
 */
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { useMutation, useQuery, useQueries as useConvexQueries } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { normalizeRecurrence, occurrencesBetween } from "@/convex/lib/recurrence";
import * as D from "@/lib/lx/days";
import { useSettings, type Settings } from "@/lib/settings";

export type Task = Doc<"tasks">;
export type Project = Doc<"projects">;
export type Priority = "p1" | "p2" | "p3" | "p4";

export const PRIORITY_LABEL: Record<Priority, string> = { p1: "Urgent", p2: "High", p3: "Medium", p4: "Low" };
export const PRIORITY_RING: Record<Priority, string> = { p1: "#F65237", p2: "#E7A42B", p3: "#4187FA", p4: "#ABABAB" };
export const STATUS_LABEL: Record<Task["status"], string> = {
  todo: "To do", planned: "Planned", in_progress: "In progress", review: "Waiting", done: "Done",
};

export const dayOf = (t: Pick<Task, "dueDate" | "scheduledDate">): string | undefined => t.dueDate || t.scheduledDate || undefined;
export const isEvent = (t: Task) => t.source === "google_calendar";
export const isDone = (t: Task) => t.status === "done";
export const startTime = (t: Task) => t.scheduledStartTime ?? t.dueTime ?? undefined;

/** "Default duration" and "Time increments", kept current from the account settings. */
export let DEFAULT_MINUTES = 30;
export let SNAP = 15;

/** Points the plain helpers at the account's settings; returns a key that changes with them. */
function applySettings(s: Settings): string {
  DEFAULT_MINUTES = Math.max(5, s.general.defaultDurationMin);
  SNAP = Math.max(5, s.calendar.snapMinutes);
  D.applyDayPrefs({ use24h: s.calendar.timeFormat === "24h", weekStartsOn: s.calendar.weekStartsOn });
  return `${DEFAULT_MINUTES}/${SNAP}/${s.calendar.timeFormat}/${s.calendar.weekStartsOn}`;
}

/** A timed task's block in minutes, or null when it is all-day or untimed. */
export function blockOf(t: Pick<Task, "isAllDay" | "scheduledStartTime" | "scheduledEndTime" | "dueTime">) {
  if (t.isAllDay) return null;
  const start = D.minutesOf(t.scheduledStartTime ?? t.dueTime);
  if (start == null) return null;
  const endRaw = D.minutesOf(t.scheduledEndTime);
  const end = endRaw != null && endRaw > start ? endRaw : Math.min(start + DEFAULT_MINUTES, 24 * 60 - 1);
  return { start, end };
}

/** One thing on one day: a real task, or a later date of a repeating one. */
export interface CalendarItem {
  id: string;
  task: Task;
  day: string;
  start: number | null;
  end: number | null;
  isRepeat: boolean;
  /** Open work from an earlier day, shown on today. */
  isOverdue: boolean;
}

interface LxData {
  loaded: boolean;
  /** Changes with the settings the helpers read, so pages redraw with them. */
  prefsKey: string;
  open: Task[];
  projects: Project[];
  archived: Project[];
  byId: Map<string, Task>;
  byDay: Map<string, Task[]>;
  overdue: Task[];
  undated: Task[];
  openCount: Map<string, number>;
  subtasks: Map<string, Task[]>;
  project: (id?: string | null) => Project | undefined;
  task: (id?: string | null) => Task | undefined;
  calendarItems: (days: string[], opts?: { done?: Task[]; repeats?: boolean; skipDaily?: boolean }) => Map<string, CalendarItem[]>;
  search: (q: string) => Task[];
}

const Ctx = createContext<LxData | null>(null);

const boardOrder = (a: Task, b: Task) => {
  const sa = blockOf(a)?.start, sb = blockOf(b)?.start;
  if (sa == null && sb == null) return a.sortOrder - b.sortOrder;
  if (sa == null) return -1;
  if (sb == null) return 1;
  return sa !== sb ? sa - sb : a.sortOrder - b.sortOrder;
};

export function LxDataProvider({ children }: { children: ReactNode }) {
  const openRaw = useQuery(api.tasks.listOpen, {});
  const projectsRaw = useQuery(api.projects.list, {});
  const { settings } = useSettings();
  const prefsKey = applySettings(settings);

  const value = useMemo<LxData>(() => {
    const t = D.today();
    const open: Task[] = [];
    const byId = new Map<string, Task>();
    const byDay = new Map<string, Task[]>();
    const overdue: Task[] = [];
    const undated: Task[] = [];
    const openCount = new Map<string, number>();
    const subtasks = new Map<string, Task[]>();
    for (const task of openRaw ?? []) {
      byId.set(task._id, task);
      if (task.parentTaskId) {
        const list = subtasks.get(task.parentTaskId) ?? [];
        list.push(task);
        subtasks.set(task.parentTaskId, list);
        continue;
      }
      if (task.projectId) openCount.set(task.projectId, (openCount.get(task.projectId) ?? 0) + 1);
      if (!isEvent(task)) open.push(task);
      const day = dayOf(task);
      if (!day) {
        if (!isEvent(task)) undated.push(task);
        continue;
      }
      const list = byDay.get(day) ?? [];
      list.push(task);
      byDay.set(day, list);
      if (day < t && !isEvent(task)) overdue.push(task);
    }
    for (const list of byDay.values()) list.sort(boardOrder);
    overdue.sort(boardOrder);
    undated.sort((a, b) => a.sortOrder - b.sortOrder);
    const all = (projectsRaw ?? []).slice().sort((a, b) => a.sortOrder - b.sortOrder);
    const projects = all.filter((p) => p.status !== "archived");
    const archived = all.filter((p) => p.status === "archived");
    const projectsById = new Map(all.map((p) => [p._id as string, p]));
    const repeating = open.filter((x) => dayOf(x) && x.recurrence);

    const item = (task: Task, day: string, isOverdue = false): CalendarItem => {
      const b = blockOf(task);
      return { id: `${task._id}@${day}`, task, day, start: b?.start ?? null, end: b?.end ?? null, isRepeat: false, isOverdue };
    };

    const calendarItems: LxData["calendarItems"] = (days, opts = {}) => {
      const out = new Map<string, CalendarItem[]>();
      if (days.length === 0) return out;
      const first = days[0], last = days[days.length - 1];
      for (const day of days) {
        const list = (byDay.get(day) ?? [])
          .filter((x) => !x.parentTaskId && (day >= t || isEvent(x)))
          .map((x) => item(x, day));
        out.set(day, list);
      }
      for (const done of opts.done ?? []) {
        const day = dayOf(done);
        if (day && out.has(day) && !done.parentTaskId) out.get(day)!.push(item(done, day));
      }
      if (out.has(t)) out.get(t)!.push(...overdue.map((x) => item(x, t, true)));
      if (opts.repeats !== false) {
        for (const task of repeating) {
          const anchor = dayOf(task)!;
          const rule = normalizeRecurrence(task.recurrence, anchor);
          if (!rule) continue;
          if (opts.skipDaily && rule.freq === "daily") continue;
          const after = anchor > t ? anchor : t;
          if (after >= last) continue;
          const from = first > D.addDays(after, 1) ? first : D.addDays(after, 1);
          const own = blockOf(task);
          for (const occ of occurrencesBetween(rule, anchor, from, last)) {
            const list = out.get(occ.date);
            if (!list) continue;
            let start = own?.start ?? null, end = own?.end ?? null;
            const slot = D.minutesOf(occ.start);
            if (!task.isAllDay && slot != null) {
              const length = own ? own.end - own.start : DEFAULT_MINUTES;
              const slotEnd = D.minutesOf(occ.end);
              start = slot;
              end = slotEnd != null && slotEnd > slot ? slotEnd : Math.min(slot + length, 24 * 60 - 1);
            }
            list.push({
              id: `${task._id}@${occ.date}`,
              task: { ...task, dueDate: occ.date, scheduledDate: occ.date },
              day: occ.date, start, end, isRepeat: true, isOverdue: false,
            });
          }
        }
      }
      for (const list of out.values()) {
        list.sort((a, b) => {
          if (a.start == null && b.start == null) return a.task.sortOrder - b.task.sortOrder;
          if (a.start == null) return -1;
          if (b.start == null) return 1;
          return a.start !== b.start ? a.start - b.start : a.task.sortOrder - b.task.sortOrder;
        });
      }
      return out;
    };

    const search = (q: string) => {
      const query = q.trim().toLowerCase();
      if (!query) return [];
      const num = query.startsWith("#") ? Number(query.slice(1)) : null;
      const out: Task[] = [];
      const inText: Task[] = [];
      for (const task of byId.values()) {
        if (num != null && !Number.isNaN(num)) { if (task.number === num) out.push(task); }
        else if (task.title.toLowerCase().includes(query)) out.push(task);
        else if (task.description?.toLowerCase().includes(query)) inText.push(task);
      }
      // Your own tasks before calendar events, then the nearest date first;
      // tasks that only mention it in their description come after.
      const distance = (x: Task) => { const d = dayOf(x); return d ? Math.abs(D.daysBetween(t, d)) : 0; };
      const order = (a: Task, b: Task) => Number(isEvent(a)) - Number(isEvent(b)) || distance(a) - distance(b);
      return [...out.sort(order), ...inText.sort(order)].slice(0, 40);
    };

    return {
      loaded: openRaw !== undefined && projectsRaw !== undefined,
      open, projects, archived, byId, byDay, overdue, undated, openCount, subtasks,
      project: (id) => (id ? projectsById.get(id) : undefined),
      task: (id) => (id ? byId.get(id) : undefined),
      calendarItems, search, prefsKey,
    };
  }, [openRaw, projectsRaw, prefsKey]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLx(): LxData {
  const v = useContext(Ctx);
  if (!v) throw new Error("useLx outside LxDataProvider");
  return v;
}

const zone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return undefined; }
};

/** The writes pages share, with the server doing Google Calendar sync. */
export function useLxActions() {
  const create = useMutation(api.tasks.create);
  const update = useMutation(api.tasks.update);
  const toggle = useMutation(api.tasks.toggleComplete);
  const remove = useMutation(api.tasks.remove);
  const { settings } = useSettings();
  const { defaultPriority, newTaskPosition } = settings.general;

  return {
    createTask: useCallback(async (input: {
      title: string; day?: string; projectId?: string; priority?: Priority; status?: Task["status"];
      columnId?: string; parentTaskId?: string; start?: string; end?: string; recurrence?: Record<string, unknown>;
    }) => {
      const title = input.title.trim();
      if (!title) return null;
      return await create({
        title,
        dueDate: input.day,
        projectId: input.projectId as Id<"projects"> | undefined,
        // New tasks take the account's default priority and place; subtasks keep theirs.
        priority: input.priority ?? (input.parentTaskId ? undefined : defaultPriority),
        placeAtTop: !input.parentTaskId && newTaskPosition === "top" ? true : undefined,
        status: input.status,
        columnId: input.columnId,
        parentTaskId: input.parentTaskId as Id<"tasks"> | undefined,
        dueTime: input.start,
        scheduledStartTime: input.start,
        scheduledEndTime: input.start ? input.end : undefined,
        recurrence: input.recurrence,
        userDate: D.today(),
        syncTimeZone: zone(),
      } as never);
    }, [create, defaultPriority, newTaskPosition]),
    update: useCallback((task: Pick<Task, "_id">, patch: Record<string, unknown>) =>
      update({ id: task._id, userDate: D.today(), syncTimeZone: zone(), ...patch } as never), [update]),
    toggleComplete: useCallback((task: Pick<Task, "_id">) =>
      toggle({ id: task._id, userDate: D.today(), syncTimeZone: zone() } as never), [toggle]),
    moveToDay: useCallback((task: Task, day: string) => {
      if (dayOf(task) === day) return;
      return update({ id: task._id, dueDate: day, scheduledDate: day, userDate: D.today(), syncTimeZone: zone() } as never);
    }, [update]),
    clearDay: useCallback((task: Task) => update({
      id: task._id, clearDueDate: true, clearScheduledDate: true, clearDueTime: true,
      clearScheduledStartTime: true, clearScheduledEndTime: true, userDate: D.today(), syncTimeZone: zone(),
    } as never), [update]),
    schedule: useCallback((task: Task, day: string, start: string, end: string) => update({
      id: task._id, dueDate: day, scheduledDate: day, dueTime: start, scheduledStartTime: start, scheduledEndTime: end,
      userDate: D.today(), syncTimeZone: zone(),
    } as never), [update]),
    clearTime: useCallback((task: Task) => update({
      id: task._id, clearDueTime: true, clearScheduledStartTime: true, clearScheduledEndTime: true,
      userDate: D.today(), syncTimeZone: zone(),
    } as never), [update]),
    remove: useCallback((task: Task) => remove({ id: task._id } as never), [remove]),
  };
}

/** Done tasks of some days (one subscription per day, only while shown). */
export function useDoneOn(days: string[], enabled = true): Task[] {
  const key = enabled ? days.join(",") : "";
  const results = useQueries(key);
  return results;
}

function useQueries(key: string): Task[] {
  const queries = useMemo(() => {
    const q: Record<string, { query: typeof api.tasks.doneOnDay; args: { day: string } }> = {};
    if (key) for (const day of key.split(",")) q[day] = { query: api.tasks.doneOnDay, args: { day } };
    return q;
  }, [key]);
  const res = useConvexQueries(queries) as Record<string, Task[] | undefined | Error>;
  return useMemo(() => Object.values(res).flatMap((v) => (Array.isArray(v) ? v : [])), [res]);
}
