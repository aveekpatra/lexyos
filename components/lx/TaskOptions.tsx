"use client";

/**
 * What a new task is filed with (Pages/TaskDraft.swift). The inline add rows
 * and the New task modal share it, so both offer the same choices: date,
 * time, priority, project and repeat.
 */
import { useCallback, useState, type ReactNode } from "react";
import { Popover } from "@base-ui/react/popover";
import { IoCalendarOutline, IoFileTrayOutline, IoFlag, IoFolderOutline, IoRepeat, IoTimeOutline } from "react-icons/io5";
import { cn } from "@/lib/utils";
import { useLx, useLxActions, DEFAULT_MINUTES, PRIORITY_LABEL, PRIORITY_RING, type Priority, type Task } from "@/lib/lx/data";
import { useSettings } from "@/lib/settings";
import * as D from "@/lib/lx/days";
import { LxMenu, LxMenuItem, LxMenuSeparator } from "@/components/lx/menu";
import { ProjectGlyph } from "@/components/ui/project-glyph";
import { MiniCalendar } from "@/components/lx/TaskPanel";

export type RepeatChoice = "none" | "daily" | "weekdays" | "weekly" | "monthly";

export type TaskDraft = {
  day?: string;
  /** "HH:MM"; the end follows from the account's default duration. */
  time?: string;
  priority: Priority;
  projectId?: string;
  repeats: RepeatChoice;
};

/** Where a row sits: its day, project or priority; the rest from Settings. */
export type DraftDefaults = Partial<Pick<TaskDraft, "day" | "projectId" | "priority">>;

const REPEAT_MENU: Record<RepeatChoice, string> = {
  none: "Doesn't repeat", daily: "Every day", weekdays: "Every weekday", weekly: "Every week", monthly: "Every month",
};
const REPEAT_CHIP: Record<RepeatChoice, string> = {
  none: "Repeat", daily: "Daily", weekdays: "Weekdays", weekly: "Weekly", monthly: "Monthly",
};
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** The rule for convex/lib/recurrence.ts, anchored on the task's day. */
export function repeatRule(choice: RepeatChoice, day: string): Record<string, unknown> | undefined {
  switch (choice) {
    case "daily": return { freq: "daily" };
    case "weekdays": return { freq: "weekly", slots: ["mon", "tue", "wed", "thu", "fri"].map((d) => ({ day: d })) };
    case "weekly": return { freq: "weekly", slots: [{ day: WEEKDAYS[D.dateOf(day).getDay()] }] };
    case "monthly": return { freq: "monthly" };
    default: return undefined;
  }
}

/** "HH:MM" plus minutes, kept inside the day. */
function addMinutes(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number);
  const total = Math.min(23 * 60 + 59, h * 60 + m + minutes);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** A fresh draft for where the row sits, with the account's default priority. */
export function useDraftDefaults() {
  const { settings } = useSettings();
  const fallback = settings.general.defaultPriority as Priority;
  return useCallback((d: DraftDefaults = {}): TaskDraft => ({
    day: d.day, projectId: d.projectId, priority: d.priority ?? fallback, repeats: "none",
  }), [fallback]);
}

/** Files a task with everything the draft says. A repeat with no date starts today. */
export function useCreateFromDraft() {
  const { createTask } = useLxActions();
  return useCallback((title: string, draft: TaskDraft, extra: { status?: Task["status"]; columnId?: string } = {}) => {
    const day = draft.repeats !== "none" && !draft.day ? D.today() : draft.day;
    return createTask({
      title, day, projectId: draft.projectId, priority: draft.priority, ...extra,
      start: draft.time, end: draft.time ? addMinutes(draft.time, DEFAULT_MINUTES) : undefined,
      recurrence: day ? repeatRule(draft.repeats, day) : undefined,
    });
  }, [createTask]);
}

/* ─── the bar ─── */

/** Date, time, priority, project and repeat as chips. Light on the pages; dark on the New task modal. */
export function TaskOptionsBar({ draft, onChange, dark = false, showsDate = true }: {
  draft: TaskDraft; onChange: (d: TaskDraft) => void; dark?: boolean; showsDate?: boolean;
}) {
  const lx = useLx();
  const project = lx.project(draft.projectId);
  const set = (patch: Partial<TaskDraft>) => onChange({ ...draft, ...patch });
  const repeatText = draft.repeats === "weekly" ? `Weekly on ${D.weekdayShort(draft.day ?? D.today())}` : REPEAT_CHIP[draft.repeats];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {showsDate && <DateChip day={draft.day} dark={dark} onPick={(day) => set({ day })} />}
      <TimeChip time={draft.time} dark={dark} onPick={(time) => set({ time })} />
      <LxMenu align="start" trigger={<button type="button" className="outline-none">
        <OptionChip dark={dark} icon={<IoFlag style={{ color: PRIORITY_RING[draft.priority] }} />}>{PRIORITY_LABEL[draft.priority]}</OptionChip>
      </button>}>
        {(["p1", "p2", "p3", "p4"] as Priority[]).map((p) => <LxMenuItem key={p} onClick={() => set({ priority: p })}>{PRIORITY_LABEL[p]}</LxMenuItem>)}
      </LxMenu>
      <LxMenu align="start" trigger={<button type="button" className="outline-none">
        {project
          ? <OptionChip dark={dark} active icon={<ProjectGlyph icon={project.icon} style={{ color: project.color }} />}>{project.name}</OptionChip>
          : <OptionChip dark={dark} icon={<IoFolderOutline />}>Project</OptionChip>}
      </button>}>
        <LxMenuItem onClick={() => set({ projectId: undefined })}>No project</LxMenuItem>
        {lx.projects.length > 0 && <LxMenuSeparator />}
        {lx.projects.map((p) => <LxMenuItem key={p._id} onClick={() => set({ projectId: p._id })}>{p.name}</LxMenuItem>)}
      </LxMenu>
      <LxMenu align="start" trigger={<button type="button" className="outline-none">
        <OptionChip dark={dark} active={draft.repeats !== "none"} icon={<IoRepeat />}>{repeatText}</OptionChip>
      </button>}>
        {(Object.keys(REPEAT_MENU) as RepeatChoice[]).map((r) => <LxMenuItem key={r} onClick={() => set({ repeats: r })}>{REPEAT_MENU[r]}</LxMenuItem>)}
      </LxMenu>
    </div>
  );
}

function dateText(day: string): string {
  const t = D.today();
  return day >= D.addDays(t, -1) && day <= D.addDays(t, 6) ? D.heading(day) : D.short(day);
}

function DateChip({ day, dark, onPick }: { day?: string; dark: boolean; onPick: (d?: string) => void }) {
  const [open, setOpen] = useState(false);
  const t = D.today();
  const pick = (d?: string) => { setOpen(false); onPick(d); };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger render={<button type="button" className="outline-none">
        {day
          ? <OptionChip dark={dark} active icon={<IoCalendarOutline style={day <= t ? { color: "#FF4B2E" } : undefined} />}>{dateText(day)}</OptionChip>
          : <OptionChip dark={dark} icon={<IoFileTrayOutline />}>No date</OptionChip>}
      </button>} />
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-[80]">
          <Popover.Popup className="lx w-[262px] rounded-xl border border-lx-border bg-white p-3 outline-none">
            <div className="flex flex-wrap gap-1.5">
              <QuickChip active={!day} onClick={() => pick(undefined)}>No date</QuickChip>
              <QuickChip active={day === t} onClick={() => pick(t)}>Today</QuickChip>
              <QuickChip active={day === D.addDays(t, 1)} onClick={() => pick(D.addDays(t, 1))}>Tomorrow</QuickChip>
              <QuickChip active={day === D.addDays(t, 7)} onClick={() => pick(D.addDays(t, 7))}>Next week</QuickChip>
            </div>
            <div className="mt-2.5"><MiniCalendar selection={day ?? t} onPick={pick} /></div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

const COMMON_TIMES = ["07:00", "09:00", "12:00", "15:00", "18:00", "20:00"];

function TimeChip({ time, dark, onPick }: { time?: string; dark: boolean; onPick: (t?: string) => void }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(time ?? "09:00");
  const pick = (t?: string) => { setOpen(false); onPick(t); };
  return (
    <Popover.Root open={open} onOpenChange={(o) => { setOpen(o); if (o) setTyped(time ?? "09:00"); }}>
      <Popover.Trigger render={<button type="button" className="outline-none">
        <OptionChip dark={dark} active={!!time} icon={<IoTimeOutline />}>{time ? D.formatTime(time) : "Time"}</OptionChip>
      </button>} />
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-[80]">
          <Popover.Popup className="lx w-[262px] rounded-xl border border-lx-border bg-white p-3 outline-none">
            <div className="grid grid-cols-3 gap-1.5">
              {COMMON_TIMES.map((t) => <QuickChip key={t} active={time === t} onClick={() => pick(t)}>{D.formatTime(t)}</QuickChip>)}
            </div>
            <div className="mt-2.5 flex items-center gap-1.5">
              <input type="time" value={typed} onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && typed) pick(typed); }}
                className="h-[26px] rounded-lg bg-lx-pill px-2 text-[12.5px] font-semibold text-lx-ink outline-none" />
              <QuickChip onClick={() => typed && pick(typed)}>Set</QuickChip>
              <span className="flex-1" />
              {time && <QuickChip onClick={() => pick(undefined)}>No time</QuickChip>}
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function QuickChip({ children, active, onClick }: { children: ReactNode; active?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className={cn("flex h-[26px] items-center justify-center rounded-lg px-2.5 text-[12.5px] font-semibold outline-none transition-colors",
        active ? "bg-[#E9E7E5] text-lx-ink" : "bg-lx-pill text-lx-secondary hover:bg-[#E9E7E5]")}>
      {children}
    </button>
  );
}

/** One choice in the bar: a flat chip, a step darker than what it sits on. Set choices read darker. */
export function OptionChip({ children, icon, active, dark }: { children: ReactNode; icon?: ReactNode; active?: boolean; dark?: boolean }) {
  return (
    <span className={cn("flex h-[26px] items-center gap-[5px] rounded-lg px-[9px] text-[12.5px] font-semibold transition-colors [&_svg]:size-[11px]",
      dark
        ? cn("bg-lx-launcher-chip hover:bg-[#333236] [&_svg]:text-lx-chrome-muted", active ? "text-white/95" : "text-white/80")
        : cn("bg-lx-pill hover:bg-[#E9E7E5] [&_svg]:text-lx-muted", active ? "text-lx-ink" : "text-lx-secondary"))}>
      {icon}{children}
    </span>
  );
}
