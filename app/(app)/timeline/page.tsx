"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** The old home: Today took its place. */
export default function TimelinePage() {
  const router = useRouter();
  useEffect(() => { router.replace("/today"); }, [router]);
  return null;
}
