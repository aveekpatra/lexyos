"use client";

/**
 * The Calendar (Calendar/*.swift): Day, 3 days, Week and Month. Every item is
 * a task with a check circle, Google events included. Blocks are roomy grey
 * cards; the start time turns red once it has passed and the task is open.
 * Drag a block to another day or time (onto the all-day row to drop the
 * time); double-click an empty slot to add a task there.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { Popover } from "@base-ui/react/popover";
import { ContextMenu } from "@base-ui/react/context-menu";
import { IoChevronBack, IoChevronDown, IoChevronForward } from "react-icons/io5";
import { MdFilterList } from "react-icons/md";
import { cn } from "@/lib/utils";
import { useLx, useLxActions, useDoneOn, blockOf, isEvent, DEFAULT_MINUTES, SNAP, type CalendarItem, type Task } from "@/lib/lx/data";
import { useNav, type CalendarMode } from "@/lib/lx/nav";
import * as D from "@/lib/lx/days";
import { useSettings } from "@/lib/settings";
import { PillButton, RoundIconButton, DayProgressRing, CompletionCircle, TaskMarker, ringOf } from "@/components/lx/ui";
import { DRAG_TYPE, TaskMenuItems } from "@/components/lx/TaskRow";
import { LxMenu, LxMenuCheck, LxMenuRadio } from "@/components/lx/menu";
import { MiniCalendar } from "@/components/lx/TaskPanel";
import { usePersisted } from "@/components/lx/pages/prefs";

const HOUR = 60;
const GUTTER = 56;
const INSET = 4;
const MIN_BLOCK = 45;
const LINE = "rgba(10,10,10,0.045)";
const MODES: CalendarMode[] = ["Day", "3 days", "Week", "Month"];

export function CalendarPage() {
  const nav = useNav();
  const lx = useLx();
  const [showDone, setShowDone] = usePersisted("lx.calendar.showDone", true);
  const [showRepeats, setShowRepeats] = usePersisted("lx.calendar.showRepeats", true);
  const day = nav.calendarDay;
  const mode = nav.calendarMode;
  const days = mode === "Day" ? [day] : mode === "3 days" ? D.range(day, 3) : mode === "Week" ? D.range(D.weekStart(day), 7) : [];
  const step = (dir: number) => {
    if (mode === "Day") nav.setCalendarDay(D.addDays(day, dir));
    else if (mode === "3 days") nav.setCalendarDay(D.addDays(day, 3 * dir));
    else if (mode === "Week") nav.setCalendarDay(D.addDays(day, 7 * dir));
    else nav.setCalendarDay(D.addMonths(day, dir));
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-2.5 pb-3 pl-[18px] pr-[26px] pt-[18px]">
        <div className="min-w-0 flex-1">
          <DateJump selection={day} onPick={nav.setCalendarDay} title={title(mode, day).main} />
          <div className="pl-2 text-[14px] text-lx-muted">{title(mode, day).sub}</div>
        </div>
        <div className="flex items-center gap-2 pt-1.5">
          <LxMenu trigger={<PillButton chevron>{mode}</PillButton>}>
            <LxMenuRadio label="View" value={mode} onChange={nav.setCalendarMode} options={MODES} />
          </LxMenu>
          <LxMenu trigger={<RoundIconButton label="What the calendar shows"><MdFilterList /></RoundIconButton>}>
            <LxMenuCheck checked={showDone} onChange={setShowDone}>Show Completed Tasks</LxMenuCheck>
            <LxMenuCheck checked={showRepeats} onChange={setShowRepeats}>Show Future Repeats</LxMenuCheck>
          </LxMenu>
          <PillButton onClick={() => nav.setCalendarDay(D.today())}>Today</PillButton>
          <RoundIconButton label="Previous" onClick={() => step(-1)}><IoChevronBack /></RoundIconButton>
          <RoundIconButton label="Next" onClick={() => step(1)}><IoChevronForward /></RoundIconButton>
        </div>
      </div>
      {!lx.loaded ? null : mode === "Month"
        ? <MonthGrid anchor={day} showDone={showDone} showRepeats={showRepeats} />
        : <TimeGrid days={days} showDone={showDone} showRepeats={showRepeats} />}
    </div>
  );
}

function title(mode: CalendarMode, day: string): { main: string; sub: string } {
  const year = day.slice(0, 4);
  const md = (d: string) => new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(D.dateOf(d));
  const range = (a: string, b: string) => a.slice(0, 7) === b.slice(0, 7) ? `${md(a)} – ${D.dayNumber(b)}` : `${md(a)} – ${md(b)}`;
  switch (mode) {
    case "Month": return { main: new Intl.DateTimeFormat(undefined, { month: "long" }).format(D.dateOf(day)), sub: year };
    case "Day": return { main: new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(D.dateOf(day)), sub: new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric", year: "numeric" }).format(D.dateOf(day)) };
    case "3 days": return { main: range(day, D.addDays(day, 2)), sub: year };
    case "Week": {
      const s = D.weekStart(day);
      return { main: range(s, D.addDays(s, 6)), sub: year };
    }
  }
}

function DateJump({ selection, onPick, title }: { selection: string; onPick: (d: string) => void; title: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger render={
        <button type="button" className={cn("flex items-center gap-1.5 rounded-lg px-2 py-1 outline-none hover:bg-lx-card", open && "bg-lx-card")}>
          <span className="text-[32px] font-bold leading-tight text-lx-ink">{title}</span>
          <IoChevronDown className={cn("size-3 text-lx-muted transition-transform", open && "rotate-180")} />
        </button>} />
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={4} className="z-[70]">
          <Popover.Popup className="lx w-[260px] rounded-xl border border-lx-border bg-white p-3 outline-none">
            <MiniCalendar selection={selection} showsToday onPick={(d) => { setOpen(false); onPick(d); }} />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/* ─── time grid ─── */

interface Entry { item: CalendarItem; start: number; end: number; dayIndex: number; column: number; columns: number }

function layoutDay(list: { item: CalendarItem; start: number; end: number }[]) {
  const sorted = [...list].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: { item: CalendarItem; start: number; end: number; column: number; columns: number }[] = [];
  let cluster: typeof out = [];
  let clusterEnd = -1;
  const flush = () => {
    const columns = Math.max(1, ...cluster.map((c) => c.column + 1));
    for (const c of cluster) c.columns = columns;
    out.push(...cluster);
    cluster = [];
  };
  for (const e of sorted) {
    const visualEnd = Math.max(e.end, e.start + MIN_BLOCK);
    if (cluster.length && e.start >= clusterEnd) flush();
    const used = new Set(cluster.filter((c) => Math.max(c.end, c.start + MIN_BLOCK) > e.start).map((c) => c.column));
    let column = 0;
    while (used.has(column)) column++;
    cluster.push({ ...e, column, columns: 1 });
    clusterEnd = Math.max(clusterEnd, visualEnd);
  }
  if (cluster.length) flush();
  return out;
}

const y = (m: number) => (m / 60) * HOUR;

function TimeGrid({ days, showDone, showRepeats }: { days: string[]; showDone: boolean; showRepeats: boolean }) {
  const lx = useLx();
  const a = useLxActions();
  const done = useDoneOn(days, showDone);
  const items = lx.calendarItems(days, { done: showDone ? done : [], repeats: showRepeats });
  const scroller = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [preview, setPreview] = useState<{ day: number; start: number } | null>(null);
  const [draft, setDraft] = useState<{ day: string; start: number } | null>(null);
  const colW = Math.max(1, (width - GUTTER) / Math.max(1, days.length));
  const t = D.today();

  useLayoutEffect(() => {
    const el = grid.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const key = days.join(",");
  // "Calendar opens at": the first hour shown on days other than today.
  const firstHour = useSettings().settings.calendar.dayStartHour;
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let hour = firstHour;
    if (days.includes(t)) hour = Math.max(0, new Date().getHours() - 1);
    else {
      const earliest = days.flatMap((d) => items.get(d) ?? []).map((i) => i.start).filter((s): s is number => s != null);
      if (earliest.length) hour = Math.min(firstHour, Math.floor(Math.min(...earliest) / 60));
    }
    el.scrollTop = hour * HOUR - 6;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const entries: Entry[] = useMemo(() => {
    const out: Entry[] = [];
    days.forEach((d, dayIndex) => {
      const timed = (items.get(d) ?? []).filter((i) => i.start != null).map((i) => ({ item: i, start: i.start!, end: i.end! }));
      for (const e of layoutDay(timed)) out.push({ ...e, dayIndex });
    });
    return out;
  }, [items, days]);

  const slotAt = (e: DragEvent | React.MouseEvent) => {
    const rect = grid.current!.getBoundingClientRect();
    const x = e.clientX - rect.left, yy = e.clientY - rect.top;
    if (x < GUTTER) return null;
    const dayIndex = Math.min(days.length - 1, Math.max(0, Math.floor((x - GUTTER) / colW)));
    const minutes = Math.round(((yy / HOUR) * 60 - DEFAULT_MINUTES / 2) / SNAP) * SNAP;
    return { day: dayIndex, start: Math.max(0, Math.min(24 * 60 - SNAP, minutes)) };
  };

  const onDrop = (e: DragEvent) => {
    const id = e.dataTransfer.getData(DRAG_TYPE);
    const slot = slotAt(e);
    setPreview(null);
    if (!id || !slot) return;
    e.preventDefault();
    const task = lx.task(id);
    if (!task || isEvent(task) || task.status === "done") return;
    const own = blockOf(task);
    const length = own ? own.end - own.start : DEFAULT_MINUTES;
    void a.schedule(task, days[slot.day], D.clock(slot.start), D.clock(Math.min(slot.start + length, 24 * 60 - 1)));
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col pr-2">
      <DayHeader days={days} items={items} />
      <AllDayRow days={days} items={items} />
      <div className="h-px" style={{ background: LINE }} />
      <div ref={scroller} className="lx-scroll min-h-0 flex-1 overflow-y-auto">
        <div
          ref={grid}
          className="relative"
          style={{ height: HOUR * 24 }}
          onDragOver={(e) => { if (!e.dataTransfer.types.includes(DRAG_TYPE)) return; e.preventDefault(); const s = slotAt(e); setPreview(s); }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setPreview(null); }}
          onDrop={onDrop}
          onDoubleClick={(e) => {
            if ((e.target as HTMLElement).closest("[data-block]")) return;
            const s = slotAt(e);
            if (s) setDraft({ day: days[s.day], start: Math.round(((e.clientY - grid.current!.getBoundingClientRect().top) / HOUR * 60) / SNAP) * SNAP });
          }}
        >
          {Array.from({ length: 24 }, (_, h) => (
            <div key={h} className="absolute inset-x-0 flex items-start gap-2.5" style={{ top: h * HOUR, height: HOUR }}>
              <div className="w-[46px] shrink-0 -translate-y-2 text-right text-[12px] tabular-nums text-lx-muted">{h === 0 ? "" : D.formatTime(D.clock(h * 60))}</div>
              <div className="h-px flex-1" style={{ background: LINE }} />
            </div>
          ))}
          {days.map((d, i) => i > 0 && (
            <div key={d} className="absolute inset-y-0 w-px" style={{ left: GUTTER + i * colW, background: LINE }} />
          ))}
          {entries.map((e) => {
            const slot = colW / e.columns;
            const w = Math.max(0, slot - INSET * (e.columns > 1 ? 1.5 : 2));
            const minutes = Math.max(e.end - e.start, MIN_BLOCK);
            return (
              <div key={e.item.id} data-block className="absolute" style={{
                left: GUTTER + e.dayIndex * colW + e.column * slot + INSET, top: y(e.start) + INSET * 0.75,
                width: w, height: Math.max(24, y(minutes) - INSET * 1.5),
              }}>
                <GridBlock item={e.item} width={w} />
              </div>
            );
          })}
          {preview && (
            <div className="pointer-events-none absolute rounded-xl border-[1.5px] border-dashed border-lx-accent" style={{
              left: GUTTER + preview.day * colW + INSET, top: y(preview.start) + INSET * 0.75, width: colW - INSET * 2, height: y(DEFAULT_MINUTES) - INSET * 1.5,
            }} />
          )}
          {draft && days.includes(draft.day) && (
            <div className="absolute z-10" style={{ left: GUTTER + days.indexOf(draft.day) * colW + INSET, top: y(draft.start) + INSET * 0.75, width: colW - INSET * 2, height: 44 }}>
              <DraftBlock slot={draft} onDone={() => setDraft(null)} />
            </div>
          )}
          <NowLine days={days} colW={colW} />
        </div>
      </div>
    </div>
  );
}

function DayHeader({ days, items }: { days: string[]; items: Map<string, CalendarItem[]> }) {
  const nav = useNav();
  const t = D.today();
  return (
    <div className="flex pb-1.5">
      <div style={{ width: GUTTER }} />
      {days.map((d) => {
        const real = (items.get(d) ?? []).filter((i) => !i.isRepeat);
        const n = D.dayNumber(d);
        const turns = n === 1 || D.addDays(d, 1).endsWith("-01");
        return (
          <button key={d} type="button" title={days.length > 1 ? "Open this day" : undefined}
            onClick={() => { if (days.length > 1) { nav.setCalendarDay(d); nav.setCalendarMode("Day"); } }}
            className={cn("mx-0.5 flex h-[34px] min-w-0 flex-1 items-baseline rounded-lg pt-[7px] outline-none hover:bg-lx-card", days.length >= 7 ? "gap-1 px-2" : "gap-1.5 px-2.5")}>
            <span className="shrink-0 text-[16px] font-semibold" style={{ color: d === t ? "var(--color-lx-accent)" : "var(--color-lx-ink)" }}>
              {d === t ? "Today" : D.weekdayShort(d)}
            </span>
            <span className="min-w-0 truncate text-[13px] tabular-nums text-lx-muted">
              {turns ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(D.dateOf(d)) : n}
            </span>
            <span className="flex-1" />
            {days.length < 7 && <span className="self-center"><DayProgressRing done={real.filter((i) => i.task.status === "done").length} total={real.length} size={14} /></span>}
          </button>
        );
      })}
    </div>
  );
}

function AllDayRow({ days, items }: { days: string[]; items: Map<string, CalendarItem[]> }) {
  const lx = useLx();
  const a = useLxActions();
  const untimed = days.map((d) => (items.get(d) ?? []).filter((i) => i.start == null));
  const rows = Math.max(1, ...untimed.map((u) => u.length));
  return (
    <div className="flex">
      <div className="shrink-0 whitespace-nowrap pt-2.5 text-right text-[11px] font-medium text-lx-muted" style={{ width: GUTTER - 10, marginRight: 10 }}>all-day</div>
      <div className="lx-noscroll flex min-w-0 flex-1 overflow-y-auto" style={{ maxHeight: Math.min(rows * 30 + 8, 128) }}>
        {days.map((d, i) => (
          <AllDayColumn key={d} day={d} items={untimed[i]} divider={i > 0} onDrop={(id) => {
            const task = lx.task(id);
            if (!task || isEvent(task)) return;
            if (blockOf(task)) void a.update(task, { dueDate: d, scheduledDate: d, clearDueTime: true, clearScheduledStartTime: true, clearScheduledEndTime: true });
            else void a.moveToDay(task, d);
          }} />
        ))}
      </div>
    </div>
  );
}

function AllDayColumn({ items, divider, onDrop }: { day: string; items: CalendarItem[]; divider: boolean; onDrop: (id: string) => void }) {
  const nav = useNav();
  const [targeted, setTargeted] = useState(false);
  return (
    <div
      className={cn("min-h-9 min-w-0 flex-1 space-y-0.5 px-1 py-1", targeted && "bg-lx-accent/[0.14]")}
      style={{ borderLeft: divider ? `1px solid ${LINE}` : undefined }}
      onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) { e.preventDefault(); setTargeted(true); } }}
      onDragLeave={() => setTargeted(false)}
      onDrop={(e) => { setTargeted(false); const id = e.dataTransfer.getData(DRAG_TYPE); if (id) onDrop(id); }}
    >
      {items.map((i) => (
        <div key={i.id} draggable={!i.isRepeat && !isEvent(i.task) && i.task.status !== "done"}
          onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, i.task._id)}
          onClick={() => nav.openTask(i.task._id)}
          className={cn("flex h-7 cursor-default items-center gap-[7px] rounded-[9px] bg-lx-pill px-2 hover:bg-lx-wash", (i.isRepeat || i.task.status === "done") && "bg-lx-card", i.isRepeat && "opacity-75")}>
          {i.isRepeat ? <TaskMarker state="repeat" color={ringOf(i.task)} size={13} /> : <CompletionCircle task={i.task} size={13} />}
          <span className={cn("truncate text-[12.5px] font-semibold",
            i.task.status === "done" ? "text-lx-muted line-through" : i.isOverdue ? "text-lx-due" : "text-lx-ink")}>{i.task.title}</span>
        </div>
      ))}
    </div>
  );
}

function GridBlock({ item, width }: { item: CalendarItem; width: number }) {
  const nav = useNav();
  const task = item.task;
  const done = task.status === "done";
  const roomy = width >= 76;
  const minutes = Math.max((item.end ?? 0) - (item.start ?? 0), MIN_BLOCK);
  const drawn = y(minutes);
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const late = !done && !item.isRepeat && (item.isOverdue || item.day < D.today() || (item.day === D.today() && nowMin > (item.end ?? 0)));
  return (
    <LxBlockMenu task={task} enabled={!item.isRepeat}>
      <div
        draggable={!item.isRepeat && !isEvent(task) && !done}
        onDragStart={(e) => { e.dataTransfer.setData(DRAG_TYPE, task._id); e.dataTransfer.effectAllowed = "move"; }}
        onClick={() => nav.openTask(task._id)}
        className={cn("flex h-full cursor-default items-start gap-2 overflow-hidden rounded-xl transition-colors",
          done || item.isRepeat ? "bg-lx-card" : "bg-lx-pill hover:bg-[#ECEAE8]", item.isRepeat && "opacity-80", roomy ? "pl-[9px] pr-1.5 pt-1.5" : "px-2 pt-1.5")}
      >
        {roomy && (item.isRepeat
          ? <span className="pt-px"><TaskMarker state="repeat" color={ringOf(task)} size={15} /></span>
          : <CompletionCircle task={task} size={15} />)}
        <div className="min-w-0 flex-1">
          <div className={cn("text-[13px] font-semibold leading-[1.25]", drawn > 95 ? "line-clamp-3" : drawn > 70 ? "line-clamp-2" : "line-clamp-1",
            done ? "text-lx-muted line-through" : "text-lx-ink")}>{task.title}</div>
          <div className={cn("truncate text-[12.5px] leading-4 tabular-nums", late ? "text-lx-due" : "text-lx-muted")}>{D.formatTime(D.clock(item.start ?? 0))}</div>
        </div>
      </div>
    </LxBlockMenu>
  );
}

function LxBlockMenu({ task, enabled, children }: { task: Task; enabled: boolean; children: React.ReactElement }) {
  if (!enabled) return children;
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger render={children} />
      <ContextMenu.Portal>
        <ContextMenu.Positioner className="z-[70]">
          <ContextMenu.Popup className="lx min-w-48 rounded-xl border border-lx-border bg-white p-1 outline-none">
            <TaskMenuItems task={task} />
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

function DraftBlock({ slot, onDone }: { slot: { day: string; start: number }; onDone: () => void }) {
  const a = useLxActions();
  const [title, setTitle] = useState("");
  const commit = () => {
    const text = title.trim();
    onDone();
    if (text) void a.createTask({ title: text, day: slot.day, start: D.clock(slot.start), end: D.clock(Math.min(slot.start + DEFAULT_MINUTES, 24 * 60 - 1)) });
  };
  return (
    <div className="h-full rounded-xl border-[1.5px] border-lx-accent bg-white px-2.5 py-1.5">
      <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New task" onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") { setTitle(""); onDone(); } }}
        className="w-full bg-transparent text-[13px] font-semibold text-lx-ink outline-none" />
      <div className="text-[12.5px] text-lx-muted">{D.formatTime(D.clock(slot.start))}</div>
    </div>
  );
}

function NowLine({ days, colW }: { days: string[]; colW: number }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 60_000); return () => clearInterval(id); }, []);
  const index = days.indexOf(D.today());
  if (index < 0) return null;
  const minutes = now.getHours() * 60 + now.getMinutes();
  return (
    <div className="pointer-events-none absolute z-20 flex items-center" style={{ left: GUTTER + index * colW - 3.5, top: y(minutes) - 3.5 }}>
      <span className="size-[7px] rounded-full bg-lx-accent" />
      <span className="h-[1.5px] bg-lx-accent" style={{ width: Math.max(0, colW - 4) }} />
    </div>
  );
}

/* ─── month ─── */

function MonthGrid({ anchor, showDone, showRepeats }: { anchor: string; showDone: boolean; showRepeats: boolean }) {
  const lx = useLx();
  const a = useLxActions();
  const nav = useNav();
  const first = D.weekStart(D.monthStart(anchor));
  const weeks = Math.ceil((D.daysBetween(first, D.addDays(D.addMonths(anchor, 1), -1)) + 1) / 7);
  const days = D.range(first, weeks * 7);
  const done = useDoneOn(days, showDone);
  const items = lx.calendarItems(days, { done: showDone ? done : [], repeats: showRepeats, skipDaily: true });
  const t = D.today();
  const month = anchor.slice(0, 7);

  return (
    <div className="flex min-h-0 flex-1 flex-col px-4 pb-4">
      <div className="grid grid-cols-7 pb-1.5">
        {days.slice(0, 7).map((d) => <div key={d} className="px-2 text-[12px] font-medium text-lx-muted">{D.weekdayShort(d)}</div>)}
      </div>
      <div className="lx-scroll grid min-h-0 flex-1 auto-rows-[minmax(88px,auto)] grid-cols-7 overflow-y-auto rounded-xl" style={{ border: `1px solid ${LINE}` }}>
        {days.map((d, i) => (
          <MonthCell key={d} day={d} items={items.get(d) ?? []} inMonth={d.slice(0, 7) === month} isToday={d === t}
            right={i % 7 < 6} bottom={i < days.length - 7}
            onOpenDay={() => { nav.setCalendarDay(d); nav.setCalendarMode("Day"); }}
            onDrop={(id) => { const task = lx.task(id); if (task) void a.moveToDay(task, d); }}
            onAdd={(title) => a.createTask({ title, day: d })} />
        ))}
      </div>
    </div>
  );
}

function MonthCell({ day, items, inMonth, isToday, right, bottom, onOpenDay, onDrop, onAdd }: {
  day: string; items: CalendarItem[]; inMonth: boolean; isToday: boolean; right: boolean; bottom: boolean;
  onOpenDay: () => void; onDrop: (id: string) => void; onAdd: (title: string) => unknown;
}) {
  const nav = useNav();
  const [targeted, setTargeted] = useState(false);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const n = D.dayNumber(day);
  return (
    <div
      className={cn("min-w-0 p-1.5", targeted && "bg-lx-accent/[0.08]")}
      style={{ borderRight: right ? `1px solid ${LINE}` : undefined, borderBottom: bottom ? `1px solid ${LINE}` : undefined }}
      onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) { e.preventDefault(); setTargeted(true); } }}
      onDragLeave={() => setTargeted(false)}
      onDrop={(e) => { setTargeted(false); const id = e.dataTransfer.getData(DRAG_TYPE); if (id) onDrop(id); }}
      onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest("[data-block]")) setAdding(true); }}
    >
      <button type="button" onClick={onOpenDay} className="mb-1 flex items-center px-1 outline-none">
        {isToday
          ? <span className="rounded-full bg-lx-accent px-1.5 text-[13px] font-bold text-white">{n}</span>
          : <span className={cn("text-[13px] font-semibold", inMonth ? "text-lx-ink/85" : "text-lx-muted")}>
              {n === 1 ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(D.dateOf(day)) : n}
            </span>}
      </button>
      <div className="space-y-0.5">
        {items.map((i) => (
          <div key={i.id} data-block draggable={!i.isRepeat && !isEvent(i.task) && i.task.status !== "done"}
            onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, i.task._id)}
            onClick={() => nav.openTask(i.task._id)}
            className={cn("flex h-[19px] cursor-default items-center gap-[5px] rounded-[7px] px-1.5",
              i.isRepeat || i.task.status === "done" ? "bg-lx-card" : "bg-lx-pill hover:bg-[#ECEAE8]", i.isRepeat && "opacity-75")}>
            {i.isRepeat ? <TaskMarker state="repeat" color={ringOf(i.task)} size={11} /> : <CompletionCircle task={i.task} size={11} />}
            <span className={cn("min-w-0 flex-1 truncate text-[11.5px] font-semibold",
              i.task.status === "done" ? "text-lx-muted line-through" : i.isOverdue ? "text-lx-due" : "text-lx-ink")}>{i.task.title}</span>
            {i.start != null && <span className="shrink-0 text-[10.5px] tabular-nums text-lx-muted">{D.formatTime(D.clock(i.start)).replace(" ", "")}</span>}
          </div>
        ))}
        {adding && (
          <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="New task"
            onBlur={() => { if (draft.trim()) void onAdd(draft); setDraft(""); setAdding(false); }}
            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { setDraft(""); setAdding(false); } }}
            className="h-[19px] w-full rounded-[7px] border border-lx-accent bg-white px-1.5 text-[11.5px] font-semibold outline-none" />
        )}
      </div>
    </div>
  );
}
