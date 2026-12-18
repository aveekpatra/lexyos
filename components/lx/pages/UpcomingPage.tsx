"use client";

/**
 * Upcoming (Pages/UpcomingPage.swift): the next 30 days as one list (the day
 * on the left, its cards on the right) or as day columns. Drop a task on a
 * day to move it; repeating tasks show on every date they will land on.
 */
import { useState } from "react";
import { IoChevronBack, IoChevronForward, IoListOutline } from "react-icons/io5";
import { BsLayoutThreeColumns } from "react-icons/bs";
import { cn } from "@/lib/utils";
import { useLx, useLxActions, useDoneOn, isEvent, type CalendarItem } from "@/lib/lx/data";
import * as D from "@/lib/lx/days";
import { PageHeader, PillButton, RoundIconButton, IconSegments, DayProgressRing } from "@/components/lx/ui";
import { TaskRow, NewTaskRow, useDropTarget } from "@/components/lx/TaskRow";
import { useCreateFromDraft } from "@/components/lx/TaskOptions";
import { useSettings } from "@/lib/settings";
import { usePersisted } from "@/components/lx/pages/prefs";

type Layout = "list" | "board";
const SPAN = 30;

export function UpcomingPage() {
  const lx = useLx();
  const t = D.today();
  const [layout, setLayout] = usePersisted<Layout>("lx.upcoming.layout", "list");
  const [boardStart, setBoardStart] = useState(t);
  const start = layout === "board" ? boardStart : t;
  const days = D.range(start, SPAN);
  const done = useDoneOn(days.slice(0, 7), layout === "board");
  const items = lx.calendarItems(days, { done: layout === "board" ? done : [] });
  const shown = (list?: CalendarItem[]) => (list ?? []).filter((i) => !i.isOverdue);
  const subtitle = layout === "board" ? `${D.short(days[0])} – ${D.short(D.addDays(days[0], 4))}` : `Next ${SPAN} days`;

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Upcoming" subtitle={subtitle}>
        <IconSegments value={layout} onChange={setLayout} options={[
          { value: "board", icon: <BsLayoutThreeColumns />, label: "Board" },
          { value: "list", icon: <IoListOutline />, label: "List" },
        ]} />
        {layout === "board" && (
          <>
            {boardStart !== t && <PillButton onClick={() => setBoardStart(t)}>Today</PillButton>}
            <RoundIconButton label="Earlier" onClick={() => setBoardStart(D.addDays(boardStart, -1))}><IoChevronBack /></RoundIconButton>
            <RoundIconButton label="Later" onClick={() => setBoardStart(D.addDays(boardStart, 1))}><IoChevronForward /></RoundIconButton>
          </>
        )}
      </PageHeader>
      {!lx.loaded ? null : layout === "list" ? (
        <div className="lx-scroll min-h-0 flex-1 overflow-y-auto px-[26px] pb-7 pt-1.5">
          {days.filter((d) => d === t || shown(items.get(d)).length > 0).map((day, i, all) => (
            <div key={day}>
              <DayRow day={day} items={shown(items.get(day))} />
              {i < all.length - 1 && <div className="my-3.5 h-px bg-black/[0.07]" />}
            </div>
          ))}
        </div>
      ) : (
        <div className="lx-scroll flex min-h-0 flex-1 overflow-x-auto pl-[18px]">
          {days.map((day) => <DayColumn key={day} day={day} items={shown(items.get(day))} />)}
        </div>
      )}
    </div>
  );
}

/** The day's add row, at the end Settings' new task placement says. */
function useAddRow(day: string) {
  const createFromDraft = useCreateFromDraft();
  const onTop = useSettings().settings.general.newTaskPosition === "top";
  const row = <NewTaskRow placeholder="Add task" defaults={{ day }} onCreate={(title, draft) => createFromDraft(title, draft)} />;
  return { onTop, row };
}

function DayRow({ day, items }: { day: string; items: CalendarItem[] }) {
  const lx = useLx();
  const a = useLxActions();
  const add = useAddRow(day);
  const drop = useDropTarget((id) => { const task = lx.task(id); if (task) void a.moveToDay(task, day); });
  return (
    <div {...drop.props} className={cn("flex items-start gap-4 rounded-[14px] p-1.5", drop.targeted && "bg-lx-accent/[0.06]")}>
      <div className="w-[130px] shrink-0 pt-1.5">
        <div className="text-[20px] font-bold" style={{ color: day === D.today() ? "var(--color-lx-accent)" : "var(--color-lx-ink)" }}>{D.heading(day)}</div>
        <div className="text-[13px] text-lx-muted">{D.short(day)}</div>
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        {add.onTop && add.row}
        {items.map((i) => <TaskRow key={i.id} task={i.task} day={i.day} isRepeat={i.isRepeat} showsDate={false} variant="card" />)}
        {items.length === 0 && <div className="rounded-xl bg-lx-card/60 px-3 py-3 text-[13.5px] text-lx-muted">Nothing planned</div>}
        {!add.onTop && add.row}
      </div>
    </div>
  );
}

function DayColumn({ day, items }: { day: string; items: CalendarItem[] }) {
  const lx = useLx();
  const a = useLxActions();
  const add = useAddRow(day);
  const drop = useDropTarget((id) => { const task = lx.task(id); if (task) void a.moveToDay(task, day); });
  const open = items.filter((i) => i.task.status !== "done");
  const done = items.filter((i) => i.task.status === "done");
  return (
    <div {...drop.props} className={cn("flex w-[270px] shrink-0 flex-col border-r border-black/[0.07] px-2.5 pt-1", drop.targeted && "bg-lx-accent/[0.05]")}>
      <div className="flex items-baseline gap-1.5 px-1 pb-2">
        <span className="text-[18px] font-bold" style={{ color: day === D.today() ? "var(--color-lx-accent)" : "var(--color-lx-ink)" }}>{D.heading(day)}</span>
        <span className="flex-1" />
        <span className="text-[12.5px] text-lx-muted">{D.short(day)}</span>
        <span className="self-center"><DayProgressRing done={done.length} total={items.filter((i) => !isEvent(i.task)).length} /></span>
      </div>
      <div className="lx-noscroll min-h-0 flex-1 space-y-2 overflow-y-auto pb-5">
        {add.onTop && add.row}
        {open.map((i) => <TaskRow key={i.id} task={i.task} day={i.day} isRepeat={i.isRepeat} showsDate={false} variant="card" />)}
        {done.map((i) => <TaskRow key={i.id} task={i.task} day={i.day} showsDate={false} variant="card" />)}
        {!add.onTop && add.row}
      </div>
    </div>
  );
}
