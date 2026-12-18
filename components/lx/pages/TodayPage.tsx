"use client";

/**
 * Today (Pages/TodayPage.swift): the planned day with a strip of the weeks
 * ahead, one plain sentence summing it up (counts in the accent), the flat
 * card of leftovers from earlier days, then the day's tasks.
 */
import { IoChevronBack, IoChevronForward, IoEllipsisHorizontal } from "react-icons/io5";
import { MdHistory } from "react-icons/md";
import { cn } from "@/lib/utils";
import { useLx, useLxActions, useDoneOn, isEvent, type CalendarItem } from "@/lib/lx/data";
import { useNav } from "@/lib/lx/nav";
import * as D from "@/lib/lx/days";
import { PageHeader, PillButton, RoundIconButton } from "@/components/lx/ui";
import { TaskRow, NewTaskRow, useDropTarget } from "@/components/lx/TaskRow";
import { LxMenu, LxMenuCheck, LxMenuItem, LxMenuSeparator } from "@/components/lx/menu";
import { usePersistedFlag } from "@/components/lx/pages/prefs";
import { useCreateFromDraft } from "@/components/lx/TaskOptions";
import { useSettings } from "@/lib/settings";
import { catchUpOverdue } from "@/components/lx/pages/overdue";

export function TodayPage() {
  const lx = useLx();
  const nav = useNav();
  const a = useLxActions();
  const t = D.today();
  const day = nav.planDay;
  const [showDone, setShowDone] = usePersistedFlag("lx.today.showDone", true);
  const doneRaw = useDoneOn([day], showDone);
  const items = lx.calendarItems([day], { done: showDone ? doneRaw : [] }).get(day) ?? [];
  const open = items.filter((i) => !i.isOverdue && i.task.status !== "done");
  const done = items.filter((i) => i.task.status === "done");
  const overdue = day === t ? items.filter((i) => i.isOverdue) : [];
  const page = useDropTarget((id) => { const task = lx.task(id); if (task) void a.moveToDay(task, day); });
  const createFromDraft = useCreateFromDraft();
  // The add row sits at one end, as Settings' new task placement says: never between open and done.
  const addOnTop = useSettings().settings.general.newTaskPosition === "top";
  const addRow = <NewTaskRow defaults={{ day }} onCreate={(title, draft) => createFromDraft(title, draft)} />;

  return (
    <div {...page.props} className={cn("flex h-full flex-col", page.targeted && "ring-2 ring-inset ring-lx-accent/50 rounded-[18px]")}>
      <PageHeader title={D.heading(day)} subtitle={D.long(day)}>
        {day !== t && <PillButton onClick={() => nav.setPlanDay(t)}>Today</PillButton>}
        <RoundIconButton label="Previous day" onClick={() => nav.setPlanDay(D.addDays(day, -1))}><IoChevronBack /></RoundIconButton>
        <RoundIconButton label="Next day" onClick={() => nav.setPlanDay(D.addDays(day, 1))}><IoChevronForward /></RoundIconButton>
        <LxMenu trigger={<RoundIconButton label="More"><IoEllipsisHorizontal /></RoundIconButton>}>
          <LxMenuCheck checked={showDone} onChange={setShowDone}>Show Completed Tasks</LxMenuCheck>
          <LxMenuSeparator />
          <LxMenuItem disabled={lx.overdue.length === 0} onClick={() => catchUpOverdue(lx.overdue, a)}>Move Overdue to Today</LxMenuItem>
        </LxMenu>
      </PageHeader>
      {!lx.loaded ? null : (
        <div className="lx-scroll min-h-0 flex-1 overflow-y-auto px-[26px] pb-7">
          <div className="space-y-[18px]">
            <DayStrip selection={day} onSelect={nav.setPlanDay} />
            <Summary day={day} items={open} overdue={overdue.length} />
            {overdue.length > 0 && (
              <div className="rounded-[14px] bg-lx-card p-2.5">
                <div className="flex items-center gap-2 px-2 pb-1">
                  <MdHistory className="size-[15px] text-lx-due" />
                  <span className="flex-1 text-[13.5px] font-semibold text-lx-ink">From earlier days you still have {overdue.length}</span>
                  <PillButton title="Daily and weekly repeats go to their next date instead" onClick={() => catchUpOverdue(lx.overdue, a)}>Move all to today</PillButton>
                </div>
                {overdue.map((i) => <TaskRow key={i.id} task={i.task} />)}
              </div>
            )}
            <div className="-mx-2 space-y-px">
              {addOnTop && addRow}
              {open.map((i) => <TaskRow key={i.id} task={i.task} day={i.day} isRepeat={i.isRepeat} showsDate={false} />)}
              {done.map((i) => <TaskRow key={i.id} task={i.task} day={i.day} showsDate={false} />)}
              {!addOnTop && addRow}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DayStrip({ selection, onSelect }: { selection: string; onSelect: (d: string) => void }) {
  const t = D.today();
  const days = D.range(t, 28);
  return (
    <div className="lx-noscroll -mx-[26px] flex gap-0.5 overflow-x-auto px-[26px]">
      {days.map((d) => <DayCell key={d} day={d} selected={d === selection} isToday={d === t} onClick={() => onSelect(d)} />)}
    </div>
  );
}

function DayCell({ day, selected, isToday, onClick }: { day: string; selected: boolean; isToday: boolean; onClick: () => void }) {
  const lx = useLx();
  const a = useLxActions();
  const drop = useDropTarget((id) => { const task = lx.task(id); if (task) void a.moveToDay(task, day); });
  return (
    <button {...drop.props} type="button" onClick={onClick}
      className={cn("flex h-[52px] w-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-[11px] outline-none transition-colors",
        selected && isToday ? "bg-lx-accent" : selected ? "bg-lx-pill" : drop.targeted ? "bg-lx-accent/[0.12]" : "hover:bg-lx-card")}>
      <span className={cn("text-[17px] font-semibold leading-none",
        selected && isToday ? "text-white" : isToday ? "text-lx-accent" : selected ? "text-lx-ink" : "text-[#6B6B6E]")}>{D.dayNumber(day)}</span>
      <span className={cn("text-[11.5px] font-medium",
        selected && isToday ? "text-white/90" : isToday ? "text-lx-accent" : "text-[#ABABAB]")}>{D.weekdayShort(day)}</span>
    </button>
  );
}

/** "Good morning, you have 1 event, 3 repeating and 2 tasks." Counts in the accent. */
function Summary({ day, items, overdue }: { day: string; items: CalendarItem[]; overdue: number }) {
  const t = D.today();
  const events = items.filter((i) => isEvent(i.task)).length;
  const work = items.filter((i) => !isEvent(i.task));
  const repeating = work.filter((i) => i.task.recurrence).length;
  const important = work.filter((i) => !i.task.recurrence && (i.task.priority === "p1" || i.task.priority === "p2")).length;
  const plain = work.length - repeating - important;
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const parts: string[] = [];
  if (events) parts.push(plural(events, "event"));
  if (repeating) parts.push(`${repeating} repeating`);
  if (important) parts.push(`${important} important`);
  if (plain > 0) parts.push(plural(plain, "task"));
  if (parts.length === 0 && overdue > 0) parts.push(`${overdue} overdue`);

  let who: string;
  if (day === t) who = D.greeting();
  else if (day === D.addDays(t, 1)) who = "Tomorrow";
  else who = "On " + (day < t ? D.long(day) : D.heading(day));
  const lead = parts.length === 0
    ? `${who}, ${day < t ? "nothing was planned." : "nothing planned yet."}`
    : `${who}, ${day < t ? "you had" : "you have"} `;

  return (
    <p className="pt-0.5 text-[17px] font-medium leading-[1.45] text-lx-ink">
      {lead}
      {parts.map((p, i) => (
        <span key={p}>
          {i > 0 && <span className="text-lx-secondary">{i === parts.length - 1 ? " and " : ", "}</span>}
          <span className="font-semibold text-lx-accent">{p}</span>
        </span>
      ))}
      {parts.length > 0 && "."}
    </p>
  );
}
