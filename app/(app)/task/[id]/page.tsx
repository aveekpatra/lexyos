"use client";

import { useEffect } from "react";
import { useParams } from "next/navigation";
import { useNav } from "@/lib/lx/nav";
import { TodayPage } from "@/components/lx/pages/TodayPage";

/** A link to one task: Today, with the task open in the side panel. */
export default function TaskPage() {
  const params = useParams<{ id: string }>();
  const nav = useNav();
  useEffect(() => { nav.openTask(params.id); }, [params.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return <TodayPage />;
}
