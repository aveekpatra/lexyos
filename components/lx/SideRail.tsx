"use client";

/**
 * The side panel when no task is open (Pages/SideRail.swift): the Inbox
 * (quick add, Overdue, the undated pile, Today), or Overdue, or the next
 * fourteen days. The title is the menu that switches between them.
 */
import { IoChevronDown } from "react-icons/io5";
import { useLx, useLxActions, dayOf } from "@/lib/lx/data";
import { useNav, type RailMode } from "@/lib/lx/nav";
import * as D from "@/lib/lx/days";
import { SectionLabel } from "@/components/lx/ui";
import { TaskRow, NewTaskRow, DropZone } from "@/components/lx/TaskRow";
import { useCreateFromDraft } from "@/components/lx/TaskOptions";
import { LxMenu, LxMenuRadio } from "@/components/lx/menu";

const MODES: RailMode[] = ["Inbox", "Overdue", "Upcoming"];

export function SideRail() {
  const nav = useNav();
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center px-[22px] pb-2 pt-[18px]">
        <LxMenu align="start" trigger={
          <button type="button" className="flex items-center gap-1.5 outline-none">
            <span className="text-[22px] font-bold text-lx-ink">{nav.railMode}</span>
            <IoChevronDown className="size-2.5 text-lx-muted" />
          </button>}>
          <LxMenuRadio label="Show" value={nav.railMode} onChange={nav.setRailMode} options={MODES} />
        </LxMenu>
      </div>
      <div className="lx-scroll min-h-0 flex-1 overflow-y-auto px-3.5 pb-5">
        {nav.railMode === "Inbox" && <InboxRail />}
        {nav.railMode === "Overdue" && <OverdueRail />}
        {nav.railMode === "Upcoming" && <UpcomingRail />}
      </div>
    </div>
  );
}

function InboxRail() {
  const lx = useLx();
  const a = useLxActions();
  const createFromDraft = useCreateFromDraft();
  const t = D.today();
  const todayItems = (lx.calendarItems([t]).get(t) ?? []).filter((i) => !i.isOverdue);
  return (
    <div className="space-y-px">
      <NewTaskRow placeholder="New task" onCreate={(title, draft) => createFromDraft(title, draft)} />
      {lx.overdue.length > 0 && (
        <>
          <SectionLabel tint="var(--color-lx-due)">Overdue</SectionLabel>
          {lx.overdue.map((task) => <TaskRow key={task._id} task={task} />)}
        </>
      )}
      <SectionLabel>Inbox</SectionLabel>
      <DropZone className="space-y-px rounded-xl" onDrop={(id) => { const task = lx.task(id); if (task && dayOf(task)) void a.clearDay(task); }}>
        {lx.undated.map((task) => <TaskRow key={task._id} task={task} />)}
        {lx.undated.length === 0 && <div className="px-2 py-1.5 text-[13.5px] text-lx-muted">Nothing waiting to be planned.</div>}
      </DropZone>
      {todayItems.length > 0 && (
        <>
          <SectionLabel>Today</SectionLabel>
          {todayItems.map((i) => <TaskRow key={i.id} task={i.task} day={i.day} isRepeat={i.isRepeat} showsDate={false} />)}
        </>
      )}
    </div>
  );
}

function OverdueRail() {
  const lx = useLx();
  return (
    <div className="space-y-px">
      {lx.overdue.map((task) => <TaskRow key={task._id} task={task} />)}
      {lx.overdue.length === 0 && <div className="px-2 pt-2 text-[13.5px] text-lx-muted">Nothing overdue.</div>}
    </div>
  );
}

function UpcomingRail() {
  const lx = useLx();
  const t = D.today();
  const days = D.range(D.addDays(t, 1), 14);
  const items = lx.calendarItems(days);
  return (
    <div className="space-y-px">
      {days.filter((d) => (items.get(d) ?? []).length > 0).map((day) => (
        <div key={day}>
          <div className="flex items-baseline gap-1.5 px-2 pb-0.5 pt-3.5">
            <span className="text-[13.5px] font-semibold text-lx-ink">{D.heading(day)}</span>
            <span className="text-[12.5px] text-lx-muted">{D.short(day)}</span>
          </div>
          {(items.get(day) ?? []).map((i) => <TaskRow key={i.id} task={i.task} day={i.day} isRepeat={i.isRepeat} showsDate={false} />)}
        </div>
      ))}
    </div>
  );
}
