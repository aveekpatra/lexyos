import { normalizeRecurrence, nextOccurrence } from "@/convex/lib/recurrence";
import * as D from "@/lib/lx/days";
import { dayOf, blockOf, type Task, type useLxActions } from "@/lib/lx/data";

/**
 * "Move all to today", as on the Mac: daily and weekly repeats go to their
 * next date (today when it is one) with the slot's time, instead of stacking
 * every weekly session on today; everything else comes to today.
 */
export function catchUpOverdue(tasks: Task[], a: ReturnType<typeof useLxActions>) {
  const t = D.today();
  for (const task of tasks) {
    const anchor = dayOf(task);
    const rule = anchor ? normalizeRecurrence(task.recurrence, anchor) : null;
    if (!anchor || !rule || (rule.freq !== "daily" && rule.freq !== "weekly")) {
      void a.moveToDay(task, t);
      continue;
    }
    const next = nextOccurrence(rule, D.addDays(t, -1), anchor);
    if (!next) { void a.moveToDay(task, t); continue; }
    if (next.start) {
      const own = blockOf(task);
      const length = own ? own.end - own.start : 30;
      const end = next.end ?? D.clock((D.minutesOf(next.start) ?? 0) + length);
      void a.schedule(task, next.date, next.start, end);
    } else {
      void a.moveToDay(task, next.date);
    }
  }
}
