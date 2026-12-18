"use client";

import { ReactNode, Suspense, useCallback, useEffect, useState } from "react";
import { ThemeSyncer } from "@/components/ThemeSyncer";
import { HelpDialog, useHelpShortcut } from "@/components/HelpDialog";
import { SettingsSyncer } from "@/components/settings/SettingsSyncer";
import { FocusTimer } from "@/components/focus/FocusTimer";
import { useSettings } from "@/lib/settings";
import FloatingPill from "@/components/command-bar/FloatingPill";
import { usePathname } from "next/navigation";
import { ConnectGoogleDialog, useGoogleConnection } from "@/components/google/ConnectGoogleDialog";
import { LxDataProvider } from "@/lib/lx/data";
import { LxNavProvider, useNav } from "@/lib/lx/nav";
import { LxShell } from "@/components/lx/Shell";
import { GoogleDialogContext } from "@/components/lx/google";

/*
 * The signed-in app: the Lexyos shell (Woday design, same as the Mac app)
 * around every page, plus the background pieces: theme and settings sync,
 * the focus timer, Google Calendar sync and its connection prompt, the agent.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  const [helpOpen, setHelpOpen] = useState(false);
  const [googleOpen, setGoogleOpen] = useState(false);
  const google = useGoogleConnection();
  const googleReady = google?.connected === true && !google.needsReconnect;
  const { settings } = useSettings();
  useHelpShortcut(useCallback(() => setHelpOpen(true), []), settings.shortcuts.help);

  // Pull calendar changes and run the sync queue on start and every 2 minutes,
  // only while a Google account is connected.
  useEffect(() => {
    if (!googleReady) return;
    const runSync = () => {
      fetch("/api/sync/pull-calendar", { method: "POST" }).catch(() => {});
      fetch("/api/sync/process-queue", { method: "POST" }).catch(() => {});
    };
    runSync();
    const interval = setInterval(runSync, 2 * 60 * 1000);
    return () => clearInterval(interval);
  }, [googleReady]);

  return (
    <LxDataProvider>
      <LxNavProvider>
        <GoogleDialogContext.Provider value={() => setGoogleOpen(true)}>
          <LxShell agent={<Agent />}>{children}</LxShell>
        </GoogleDialogContext.Provider>
        <ThemeSyncer />
        <SettingsSyncer />
        <FocusTimer />
        <Suspense fallback={null}>
          <ConnectGoogleDialog open={googleOpen} onOpenChange={setGoogleOpen} />
        </Suspense>
        <HelpDialog open={helpOpen} onOpenChange={setHelpOpen} />
      </LxNavProvider>
    </LxDataProvider>
  );
}

/** The agent sits in the side panel slot; an open task takes the slot over, as on the Mac. */
function Agent() {
  const nav = useNav();
  const onSettings = usePathname().startsWith("/settings");
  return <FloatingPill open={nav.agentOpen && nav.openTaskId == null && !onSettings} onOpenChange={nav.setAgentOpen} />;
}
