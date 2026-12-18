"use client";

import { useParams } from "next/navigation";
import { NotesPage } from "@/components/lx/pages/NotesPage";

export default function Page() {
  const params = useParams<{ id?: string[] }>();
  return <NotesPage noteId={params.id?.[0] ?? null} />;
}
