"use client";
import { SettingsPage } from "@/components/lx/pages/SettingsPage";
import { useOpenGoogle } from "@/components/lx/google";
export default function Page() {
  const openGoogle = useOpenGoogle();
  return <SettingsPage onOpenGoogle={openGoogle} />;
}
