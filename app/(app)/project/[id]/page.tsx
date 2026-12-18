"use client";

import { useParams } from "next/navigation";
import { TaskListPage } from "@/components/lx/pages/TaskListPage";

export default function ProjectPage() {
  const params = useParams<{ id: string }>();
  return <TaskListPage key={params.id} projectId={params.id} />;
}
