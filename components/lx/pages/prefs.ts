"use client";

export { usePersisted } from "@/lib/lx/store";
import { usePersisted } from "@/lib/lx/store";

export const usePersistedFlag = (key: string, initial: boolean) => usePersisted<boolean>(key, initial);
