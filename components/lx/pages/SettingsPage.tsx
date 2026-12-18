"use client";

/**
 * Settings as a page, laid out like the Mac's: categories in a narrow list on
 * the left (a grey pill marks the open one), the category's settings on the
 * right. The settings themselves are the web's own sections.
 */
import { useState } from "react";
import type { IconType } from "react-icons";
import {
  IoPersonCircleOutline, IoSettingsOutline, IoKeypadOutline, IoCalendarOutline, IoAlarmOutline, IoTimerOutline,
  IoStatsChartOutline, IoMailOutline, IoLinkOutline, IoSparklesOutline,
} from "react-icons/io5";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/lx/ui";
import { AccountSection } from "@/components/settings/sections/AccountSection";
import { GeneralSection } from "@/components/settings/sections/GeneralSection";
import { ShortcutsSection } from "@/components/settings/sections/ShortcutsSection";
import { CalendarAccountsSection } from "@/components/settings/sections/CalendarAccountsSection";
import { DueDatesSection } from "@/components/settings/sections/DueDatesSection";
import { PomodoroSection } from "@/components/settings/sections/PomodoroSection";
import { AnalyticsSection } from "@/components/settings/sections/AnalyticsSection";
import { EmailForwardingSection } from "@/components/settings/sections/EmailForwardingSection";
import { McpSection } from "@/components/settings/sections/McpSection";
import { AiSection } from "@/components/settings/sections/AiSection";

type Id = "general" | "calendars" | "due-dates" | "pomodoro" | "shortcuts" | "analytics" | "email" | "mcp" | "ai" | "account";

const CATEGORIES: { id: Id; label: string; icon: IconType }[] = [
  { id: "general", label: "General", icon: IoSettingsOutline },
  { id: "calendars", label: "Calendars", icon: IoCalendarOutline },
  { id: "due-dates", label: "Due dates", icon: IoAlarmOutline },
  { id: "pomodoro", label: "Focus", icon: IoTimerOutline },
  { id: "shortcuts", label: "Shortcuts", icon: IoKeypadOutline },
  { id: "analytics", label: "Analytics", icon: IoStatsChartOutline },
  { id: "email", label: "Email", icon: IoMailOutline },
  { id: "mcp", label: "MCP and API", icon: IoLinkOutline },
  { id: "ai", label: "AI assistant", icon: IoSparklesOutline },
  { id: "account", label: "Account", icon: IoPersonCircleOutline },
];

export function SettingsPage({ onOpenGoogle }: { onOpenGoogle: () => void }) {
  const [section, setSection] = useState<Id>("general");
  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Settings" subtitle="Lexyos on the web" />
      <div className="flex min-h-0 flex-1 gap-6 px-[26px] pb-6">
        <nav className="w-[180px] shrink-0 space-y-0.5">
          {CATEGORIES.map((c) => {
            const active = section === c.id;
            return (
              <button key={c.id} type="button" onClick={() => setSection(c.id)}
                className={cn("flex h-8 w-full items-center gap-2.5 rounded-full px-3 text-left text-[13.5px] font-medium outline-none transition-colors",
                  active ? "bg-lx-pill text-lx-ink" : "text-lx-secondary hover:bg-lx-card")}>
                <c.icon className={cn("size-[15px]", active ? "text-lx-accent" : "text-lx-secondary")} />
                {c.label}
              </button>
            );
          })}
        </nav>
        <div className="lx-scroll min-w-0 flex-1 overflow-y-auto">
          <div className="lx-settings flex max-w-[640px] flex-col gap-6 pb-8">
            {section === "account" && <AccountSection />}
            {section === "general" && <GeneralSection />}
            {section === "shortcuts" && <ShortcutsSection />}
            {section === "calendars" && <CalendarAccountsSection onOpenGoogle={onOpenGoogle} />}
            {section === "due-dates" && <DueDatesSection />}
            {section === "pomodoro" && <PomodoroSection />}
            {section === "analytics" && <AnalyticsSection />}
            {section === "email" && <EmailForwardingSection />}
            {section === "mcp" && <McpSection />}
            {section === "ai" && <AiSection />}
          </div>
        </div>
      </div>
    </div>
  );
}
