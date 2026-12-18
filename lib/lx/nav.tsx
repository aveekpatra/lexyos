"use client";

/**
 * Shell state shared by the top bar, sidebar, pages and the side panel, as
 * MainWindow holds it on the Mac. Pages are routes; everything else lives
 * here, and the bits worth keeping across visits go to localStorage.
 */
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { usePersisted } from "@/lib/lx/store";
import * as D from "@/lib/lx/days";

export type RailMode = "Inbox" | "Overdue" | "Upcoming";
export type CalendarMode = "Day" | "3 days" | "Week" | "Month";

interface Nav {
  openTaskId: string | null;
  openTask: (id: string | null) => void;
  agentOpen: boolean;
  setAgentOpen: (v: boolean) => void;
  toggleAgent: () => void;
  railOpen: boolean;
  railMode: RailMode;
  setRailMode: (m: RailMode) => void;
  sidePanelVisible: boolean;
  toggleSidePanel: () => void;
  sidebarHidden: boolean;
  toggleSidebar: () => void;
  composerOpen: boolean;
  setComposerOpen: (v: boolean) => void;
  planDay: string;
  setPlanDay: (d: string) => void;
  calendarMode: CalendarMode;
  setCalendarMode: (m: CalendarMode) => void;
  calendarDay: string;
  setCalendarDay: (d: string) => void;
  settingsSection: boolean;
  setSettingsSection: (v: boolean) => void;
}

const Ctx = createContext<Nav | null>(null);

export function LxNavProvider({ children, onSettings }: { children: ReactNode; onSettings?: boolean }) {
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [agentOpen, setAgentOpenRaw] = usePersisted("lx.agentOpen", false);
  const [railOpen, setRailOpen] = usePersisted("lx.railOpen", true);
  const [railMode, setRailMode] = usePersisted<RailMode>("lx.railMode", "Inbox");
  const [sidebarHidden, setSidebarHidden] = usePersisted("lx.sidebarHidden", false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [planDay, setPlanDay] = useState(D.today());
  const [calendarMode, setCalendarMode] = usePersisted<CalendarMode>("lx.calendarMode", "Week");
  const [calendarDay, setCalendarDay] = useState(D.today());
  const [settingsSection, setSettingsSection] = useState(!!onSettings);

  const value = useMemo<Nav>(() => ({
    openTaskId,
    openTask: (id) => setOpenTaskId(id),
    agentOpen,
    setAgentOpen: (v) => setAgentOpenRaw(v),
    toggleAgent: () => setAgentOpenRaw((v) => !v),
    railOpen,
    railMode,
    setRailMode,
    sidePanelVisible: !settingsSection && (openTaskId != null || railOpen),
    toggleSidePanel: () => {
      // Closes whatever the panel shows (task or agent), else toggles the rail.
      if (openTaskId != null || agentOpen) { setOpenTaskId(null); setAgentOpenRaw(false); }
      else setRailOpen((v) => !v);
    },
    sidebarHidden,
    toggleSidebar: () => setSidebarHidden((v) => !v),
    composerOpen,
    setComposerOpen,
    planDay,
    setPlanDay,
    calendarMode,
    setCalendarMode,
    calendarDay,
    setCalendarDay,
    settingsSection,
    setSettingsSection,
  }), [openTaskId, agentOpen, railOpen, railMode, sidebarHidden, composerOpen, planDay, calendarMode, calendarDay,
       settingsSection, setAgentOpenRaw, setRailMode, setRailOpen, setSidebarHidden, setCalendarMode]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useNav(): Nav {
  const v = useContext(Ctx);
  if (!v) throw new Error("useNav outside LxNavProvider");
  return v;
}
